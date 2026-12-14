import { NextResponse } from "next/server";
import { publishCarouselToFacebookPage } from "../../../lib/facebookPage";
import { publishCarouselToInstagram } from "../../../lib/instagramPublishing";
import { requireActiveSubscription } from "../../../lib/onboarding";
import { isInlineImageUrl, uploadProductImageIfNeeded } from "../../../lib/productImageStorage";
import { createSupabaseServiceRole, getAuthenticatedUser, hasSupabaseServiceRoleKey } from "../../../lib/supabaseServer";

export const runtime = "nodejs";

async function safeSaveExport(supabase, values) {
    try {
        const { error } = await supabase.from("social_exports").insert(values);
        if (!error) return;
        const { client_id, content_type, ...fallback } = values;
        await supabase.from("social_exports").insert(fallback);
    } catch {}
}

export async function POST(request) {
    const { user, error: authError } = await getAuthenticatedUser(request);
    if (authError || !user) return NextResponse.json({ error: authError || "Not authenticated." }, { status: 401 });
    if (!hasSupabaseServiceRoleKey()) {
        return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY is required before publishing carousels." }, { status: 503 });
    }

    const access = await requireActiveSubscription(user.id);
    if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status || 403 });

    const body = await request.json().catch(() => ({}));
    const rawImages = Array.isArray(body.images) ? body.images : [];
    const caption = String(body.caption || "").trim();
    const channels = Array.isArray(body.channels) && body.channels.length ? body.channels : ["instagram"];
    const productIds = Array.isArray(body.productIds) ? body.productIds : [];

    if (rawImages.length < 2) {
        return NextResponse.json({ error: "Select at least 2 images to publish a carousel." }, { status: 400 });
    }

    const publicImageUrls = [];
    try {
        for (let index = 0; index < Math.min(10, rawImages.length); index += 1) {
            const url = String(rawImages[index] || "").trim();
            if (!url) continue;
            if (isInlineImageUrl(url)) {
                const uploaded = await uploadProductImageIfNeeded(url, {
                    userId: user.id,
                    productId: `carousel-${Date.now()}-${index}`,
                    label: `carousel-slide-${index + 1}`,
                });
                publicImageUrls.push(uploaded);
            } else {
                publicImageUrls.push(url);
            }
        }
    } catch (uploadError) {
        return NextResponse.json({ error: uploadError.message || "Could not prepare carousel slides for publishing." }, { status: 500 });
    }

    if (publicImageUrls.length < 2) {
        return NextResponse.json({ error: "At least 2 valid slide images are required." }, { status: 400 });
    }

    const supabase = createSupabaseServiceRole();
    const mockMode = process.env.NEXT_PUBLIC_META_MOCK_MODE === "true";
    const { data: connectionRows } = await supabase
        .from("social_connections")
        .select("channel, external_account_id, external_account_name, access_token, status")
        .eq("user_id", user.id)
        .in("channel", ["instagram", "facebook"]);

    const connectionMap = new Map((connectionRows || []).map((row) => [row.channel, row]));
    const results = {};

    for (const channel of channels) {
        if (!["instagram", "facebook"].includes(channel)) continue;
        const connection = connectionMap.get(channel);

        if (!mockMode && connection?.status !== "connected") {
            results[channel] = {
                ok: false,
                message: `Connect your ${channel === "instagram" ? "Instagram Business" : "Facebook Page"} account in Publish / Connections first.`,
            };
            continue;
        }

        try {
            const published = channel === "instagram"
                ? await publishCarouselToInstagram({ imageUrls: publicImageUrls, caption, connection, mockMode })
                : await publishCarouselToFacebookPage({ imageUrls: publicImageUrls, caption, connection, mockMode });

            await safeSaveExport(supabase, {
                user_id: user.id,
                client_id: user.id,
                product_id: productIds[0] || null,
                channel: channel === "instagram" ? "instagram" : "facebook_page",
                content_type: "carousel",
                status: "published",
                external_post_id: published.externalPostId,
                error_message: null,
            });

            results[channel] = {
                ok: true,
                externalPostId: published.externalPostId,
                message: `${channel === "instagram" ? "Instagram Carousel" : "Facebook Multi-Photo Carousel"} published successfully.`,
            };
        } catch (error) {
            await safeSaveExport(supabase, {
                user_id: user.id,
                client_id: user.id,
                product_id: productIds[0] || null,
                channel: channel === "instagram" ? "instagram" : "facebook_page",
                content_type: "carousel",
                status: "failed",
                external_post_id: null,
                error_message: error.message,
            });

            results[channel] = {
                ok: false,
                message: error.message || `Could not publish carousel to ${channel}.`,
            };
        }
    }

    const anySucceeded = Object.values(results).some((item) => item.ok);
    return NextResponse.json(
        {
            ok: anySucceeded,
            results,
            slideUrls: publicImageUrls,
            message: anySucceeded ? "Carousel export completed." : "Could not publish carousel. Check channel details below.",
        },
        { status: anySucceeded ? 201 : 502 }
    );
}
