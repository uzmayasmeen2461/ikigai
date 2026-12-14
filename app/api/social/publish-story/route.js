import { NextResponse } from "next/server";
import { publishStoryToFacebookPage } from "../../../lib/facebookPage";
import { publishStoryToInstagram } from "../../../lib/instagramPublishing";
import { requireActiveSubscription } from "../../../lib/onboarding";
import {
    isInlineImageUrl,
    isInlineVideoUrl,
    uploadProductImageIfNeeded,
    uploadProductVideoIfNeeded,
} from "../../../lib/productImageStorage";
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
        return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY is required before publishing stories." }, { status: 503 });
    }

    const access = await requireActiveSubscription(user.id);
    if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status || 403 });

    const body = await request.json().catch(() => ({}));
    const rawMediaUrl = String(body.mediaUrl || "").trim();
    const mediaKind = body.mediaKind === "video" ? "video" : "image";
    const caption = String(body.caption || "").trim();
    const channels = Array.isArray(body.channels) && body.channels.length ? body.channels : ["instagram"];
    const productId = body.productId || null;

    if (!rawMediaUrl) {
        return NextResponse.json({ error: "Create or upload a Story image or video first." }, { status: 400 });
    }

    let publicMediaUrl = rawMediaUrl;
    try {
        if (mediaKind === "video" && isInlineVideoUrl(rawMediaUrl)) {
            publicMediaUrl = await uploadProductVideoIfNeeded(rawMediaUrl, {
                userId: user.id,
                productId: productId || `story-${Date.now()}`,
                label: "orva-story-video",
            });
        } else if (isInlineImageUrl(rawMediaUrl)) {
            publicMediaUrl = await uploadProductImageIfNeeded(rawMediaUrl, {
                userId: user.id,
                productId: productId || `story-${Date.now()}`,
                label: "orva-story",
            });
        }
    } catch (uploadError) {
        return NextResponse.json({ error: uploadError.message || "Could not prepare Story media for publishing." }, { status: 500 });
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
                ? await publishStoryToInstagram({ mediaUrl: publicMediaUrl, mediaKind, connection, mockMode })
                : await publishStoryToFacebookPage({ mediaUrl: publicMediaUrl, mediaKind, caption, connection, mockMode });

            await safeSaveExport(supabase, {
                user_id: user.id,
                client_id: user.id,
                product_id: productId,
                channel: channel === "instagram" ? "instagram" : "facebook_page",
                content_type: "story",
                status: "published",
                external_post_id: published.externalPostId,
                error_message: null,
            });

            results[channel] = {
                ok: true,
                externalPostId: published.externalPostId,
                message: `${channel === "instagram" ? "Instagram Story" : "Facebook Story"} published successfully.`,
            };
        } catch (error) {
            await safeSaveExport(supabase, {
                user_id: user.id,
                client_id: user.id,
                product_id: productId,
                channel: channel === "instagram" ? "instagram" : "facebook_page",
                content_type: "story",
                status: "failed",
                external_post_id: null,
                error_message: error.message,
            });

            results[channel] = {
                ok: false,
                message: error.message || `Could not publish Story to ${channel}.`,
            };
        }
    }

    const anySucceeded = Object.values(results).some((item) => item.ok);
    return NextResponse.json(
        {
            ok: anySucceeded,
            results,
            mediaUrl: publicMediaUrl,
            message: anySucceeded ? "Story published successfully." : "Could not publish Story. Check channel details below.",
        },
        { status: anySucceeded ? 201 : 502 }
    );
}
