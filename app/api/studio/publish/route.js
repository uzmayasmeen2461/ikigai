import { NextResponse } from "next/server";
import { requireCampaignRequest } from "../../campaigns/_shared";
import { requireActiveSubscription } from "../../../lib/onboarding";
import { uploadProductImageIfNeeded } from "../../../lib/productImageStorage";
import { parseStudioPost, sendStudioPost } from "../../../lib/studioMedia.mjs";

export const maxDuration = 60;

const failure = (error, status) => NextResponse.json({ error }, { status });

export async function POST(request) {
    const auth = await requireCampaignRequest(request);
    if (auth.errorResponse) return auth.errorResponse;
    const { user, supabase } = auth;
    const { data: profile, error: roleError } = await supabase.from("users").select("role").eq("id", user.id).maybeSingle();
    if (roleError || profile?.role !== "client") return failure("Only business accounts can publish.", 403);
    const input = parseStudioPost(await request.json().catch(() => null));
    if (!input) return failure("Check the photos and destination.", 400);
    const { attemptId, channel, format, caption, photos } = input;
    if (!(process.env.STUDIO_PUBLISH_FORMATS || "").split(",").includes(`${channel}:${format}`)) {
        return failure("Publishing is not enabled for this format and destination.", 403);
    }
    const access = await requireActiveSubscription(user.id);
    if (!access.ok) return failure(access.error || "An active ORVA plan is required.", 403);
    const { data: connection, error: connectionError } = await supabase.from("social_connections")
        .select("external_account_id, access_token, token_expires_at, metadata")
        .eq("user_id", user.id).eq("channel", channel).eq("status", "connected").maybeSingle();
    if (connectionError) return failure("Could not load your connection.", 503);
    const accountId = connection?.external_account_id;
    if (!accountId || !/^\d+$/.test(accountId) || !connection.access_token ||
        (connection.token_expires_at && !(Date.parse(connection.token_expires_at) > Date.now())) ||
        (channel === "instagram" && connection.metadata?.oauth_provider !== "instagram_business_login")) {
        return failure("Reconnect the destination before publishing.", 403);
    }

    const facebook = channel === "facebook";
    const version = (facebook ? null : process.env.INSTAGRAM_GRAPH_VERSION) || process.env.META_GRAPH_VERSION || "v22.0";
    if (!/^v\d+\.\d+$/.test(version) || !(process.env.STUDIO_VERIFIED_GRAPH_VERSIONS || "").split(",").includes(version)) {
        return failure("This Meta API version has not been verified for Studio publishing.", 403);
    }
    const host = facebook ? "graph.facebook.com" : "graph.instagram.com";
    async function graph(path, parameters) {
        const response = await fetch(`https://${host}/${version}/${path}`, {
            ...(parameters ? { method: "POST", body: new URLSearchParams(parameters) } : {}),
            headers: { Authorization: `Bearer ${connection.access_token}` },
            cache: "no-store",
            signal: AbortSignal.timeout(8000),
        });
        const body = await response.json();
        if (!response.ok || body.error) throw new Error("Meta rejected the request.");
        return body;
    }
    try {
        const profile = await graph(`me?fields=${format === "story" ? "id,account_type" : "id"}`);
        if (!profile.id || (facebook && String(profile.id) !== String(accountId)) ||
            (format === "story" && profile.account_type !== "BUSINESS")) {
            return failure("This connection is not eligible. Photo Stories require an Instagram Business account.", 403);
        }
    } catch {
        return failure("Meta could not verify this connection. Reconnect and try again.", 403);
    }

    const { error: claimError } = await supabase.from("studio_publications")
        .insert({ user_id: user.id, attempt_id: attemptId, channel, format, status: "pending" });
    if (claimError?.code === "23505") return failure("This attempt already exists. Check your social account before trying again.", 409);
    if (claimError) return failure("Publishing history is unavailable. No post was sent.", 503);

    const update = (values) => supabase.from("studio_publications").update(values)
        .eq("user_id", user.id).eq("attempt_id", attemptId);
    let submitted = false;
    try {
        const urls = await Promise.all(photos.map((photo, index) => uploadProductImageIfNeeded(photo, {
            userId: user.id, productId: attemptId, label: `studio-${index + 1}`,
        })));
        const started = Date.now();
        const id = await sendStudioPost({ channel, format, accountId, urls, caption, graph, beforePublish: () => { submitted = true; },
            waitUntilReady: async (container) => {
                while (Date.now() - started < 25_000) {
                    const result = await graph(`${container}?fields=status_code`);
                    if (result.status_code === "FINISHED") return;
                    if (result.status_code !== "IN_PROGRESS") break;
                    await new Promise((resolve) => setTimeout(resolve, 1200));
                }
                throw new Error("Meta did not finish processing the media.");
            },
        });
        const { error } = await update({ status: "published", external_post_id: id });
        if (error) throw error;
        return NextResponse.json({ id });
    } catch {
        await update({ status: submitted ? "unconfirmed" : "failed" });
        return failure(submitted ? "Publication could not be confirmed. Check your social account before posting again." : "No post was sent. Check your connection and try with a new draft.", 502);
    }
}
