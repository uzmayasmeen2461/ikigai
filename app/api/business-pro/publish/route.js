import { NextResponse } from "next/server";
import { getUserRole, requireActiveSubscription } from "../../../lib/onboarding";
import { createSupabaseServiceRole, getAuthenticatedUser, hasSupabaseServiceRoleKey } from "../../../lib/supabaseServer";
import { isInlineImageUrl, publicProductImageFields, uploadProductImageIfNeeded } from "../../../lib/productImageStorage";
import { publishProductToInstagram } from "../../../lib/instagramPublishing";
import { publishProductToFacebookPage } from "../../../lib/facebookPage";
import { nowISTISOString } from "../../../lib/istDate";

export const runtime = "nodejs";
export const maxDuration = 60;

async function safeSaveExport(supabase, values) {
    try {
        const { error } = await supabase.from("social_exports").insert(values);
        if (!error) return;
        const { client_id, content_type, ...fallback } = values;
        await supabase.from("social_exports").insert(fallback);
    } catch {}
}

/**
 * POST /api/business-pro/publish
 * 1-click publish a universal catalog item to Instagram AND Facebook Page together!
 * If the item (e.g. freshly imported from Tally/Excel) has no photo yet, accepts a generated
 * 1080x1080 branded poster data URL, saves it to Supabase Storage + `products`, and publishes live!
 */
export async function POST(request) {
    const { user, error: authError } = await getAuthenticatedUser(request);
    if (authError || !user) return NextResponse.json({ error: authError || "Not authenticated." }, { status: 401 });
    if (!hasSupabaseServiceRoleKey()) {
        return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY is required before publishing." }, { status: 503 });
    }

    const supabase = createSupabaseServiceRole();
    const role = await getUserRole(supabase, user.id);

    if (role !== "admin") {
        const { data: fresh } = await supabase.auth.admin.getUserById(user.id).catch(() => ({ data: { user: null } }));
        const appMeta = fresh?.user?.app_metadata || user?.app_metadata || {};
        if (!appMeta.business_pro_enabled) {
            return NextResponse.json({ error: "Business Pro Studio requires admin activation." }, { status: 403 });
        }
        const access = await requireActiveSubscription(user.id);
        if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status || 403 });
    }

    const body = await request.json().catch(() => ({}));
    const orvaProductId = String(body.orvaProductId || body.productId || "").trim();
    const caption = String(body.caption || "").trim();
    const requestedChannels = Array.isArray(body.channels) && body.channels.length
        ? body.channels.filter((c) => c === "instagram" || c === "facebook")
        : ["instagram", "facebook"];
    const generatedPosterDataUrl = String(body.generatedPosterDataUrl || "").trim();

    if (!orvaProductId) {
        return NextResponse.json({ error: "Select a saved catalog product first." }, { status: 400 });
    }
    if (!requestedChannels.length) {
        return NextResponse.json({ error: "Select at least Instagram or Facebook to publish." }, { status: 400 });
    }

    const { data: product } = await supabase
        .from("products")
        .select("*")
        .eq("id", orvaProductId)
        .maybeSingle();

    if (!product || (product.user_id !== user.id && product.client_id !== user.id)) {
        return NextResponse.json({ error: "Product not found in your catalog." }, { status: 404 });
    }

    let publishProduct = { ...product };
    let savedImageUrl = publishProduct.cleaned_image_url || publishProduct.image_url || "";

    try {
        if (!savedImageUrl && generatedPosterDataUrl && isInlineImageUrl(generatedPosterDataUrl)) {
            savedImageUrl = await uploadProductImageIfNeeded(generatedPosterDataUrl, {
                userId: user.id,
                productId: product.id,
                label: "auto-poster",
            });
            publishProduct.image_url = savedImageUrl;
            publishProduct.cleaned_image_url = savedImageUrl;
            await supabase
                .from("products")
                .update({
                    image_url: savedImageUrl,
                    cleaned_image_url: savedImageUrl,
                    updated_at: nowISTISOString(),
                })
                .eq("id", product.id);
        } else if (savedImageUrl) {
            publishProduct = await publicProductImageFields(publishProduct, {
                userId: user.id,
                productId: product.id,
            });
            if (publishProduct.image_url !== product.image_url || publishProduct.cleaned_image_url !== product.cleaned_image_url) {
                savedImageUrl = publishProduct.cleaned_image_url || publishProduct.image_url || "";
                await supabase
                    .from("products")
                    .update({
                        image_url: publishProduct.image_url,
                        cleaned_image_url: publishProduct.cleaned_image_url,
                        updated_at: nowISTISOString(),
                    })
                    .eq("id", product.id);
            }
        }
    } catch (imgErr) {
        return NextResponse.json({ error: imgErr?.message || "Could not prepare product image for publishing." }, { status: 500 });
    }

    if (!publishProduct.cleaned_image_url && !publishProduct.image_url) {
        return NextResponse.json({ error: "Please upload a product photo or allow ORVA to generate a branded poster before publishing." }, { status: 400 });
    }

    const mockMode = process.env.NEXT_PUBLIC_META_MOCK_MODE === "true";
    const { data: connectionRows } = await supabase
        .from("social_connections")
        .select("channel, external_account_id, external_account_name, access_token, status")
        .eq("user_id", user.id)
        .in("channel", ["instagram", "facebook"]);

    const connectionMap = new Map((connectionRows || []).map((row) => [row.channel, row]));
    const results = {};

    // Publish to both Instagram & Facebook in parallel for fast 1-click response!
    await Promise.all(
        requestedChannels.map(async (channel) => {
            const connection = connectionMap.get(channel);
            if (!mockMode && connection?.status !== "connected") {
                results[channel] = {
                    ok: false,
                    message: `Connect your ${channel === "instagram" ? "Instagram Business" : "Facebook Page"} in Publish / Connections first.`,
                };
                return;
            }

            try {
                const published = channel === "instagram"
                    ? await publishProductToInstagram({ product: publishProduct, connection, mockMode, caption })
                    : await publishProductToFacebookPage({ product: publishProduct, connection, mockMode, caption });

                await safeSaveExport(supabase, {
                    user_id: user.id,
                    client_id: user.id,
                    product_id: product.id,
                    channel: channel === "instagram" ? "instagram" : "facebook_page",
                    content_type: "post",
                    status: "published",
                    external_post_id: published.externalPostId,
                    error_message: null,
                });

                results[channel] = {
                    ok: true,
                    externalPostId: published.externalPostId,
                    message: `${channel === "instagram" ? "Instagram" : "Facebook Page"} published successfully!`,
                };
            } catch (err) {
                await safeSaveExport(supabase, {
                    user_id: user.id,
                    client_id: user.id,
                    product_id: product.id,
                    channel: channel === "instagram" ? "instagram" : "facebook_page",
                    content_type: "post",
                    status: "failed",
                    external_post_id: null,
                    error_message: err?.message || "Publish failed.",
                });
                results[channel] = {
                    ok: false,
                    message: err?.message || `Could not publish to ${channel}.`,
                };
            }
        })
    );

    const succeededCount = Object.values(results).filter((r) => r.ok).length;
    if (succeededCount > 0) {
        await supabase
            .from("products")
            .update({
                last_promoted_at: nowISTISOString(),
                promotion_count: Number(product.promotion_count || 0) + succeededCount,
                updated_at: nowISTISOString(),
            })
            .eq("id", product.id);
    }

    const bothSucceeded = requestedChannels.length === 2 && results.instagram?.ok && results.facebook?.ok;
    const summaryMessage = bothSucceeded
        ? "Published to BOTH Instagram & Facebook Page together!"
        : succeededCount > 0
            ? "Published! Check channel details below."
            : "Could not publish. Check your Instagram & Facebook connection status below.";

    return NextResponse.json(
        {
            ok: succeededCount > 0,
            results,
            savedImageUrl,
            message: summaryMessage,
        },
        { status: succeededCount > 0 ? 201 : 502 }
    );
}
