import {
    publishCarouselToFacebookPage,
    publishProductReelToFacebookPage,
    publishProductToFacebookPage,
    publishStoryToFacebookPage,
} from "./facebookPage";
import {
    publishCarouselToInstagram,
    publishProductReelToInstagram,
    publishProductToInstagram,
    publishStoryToInstagram,
} from "./instagramPublishing";
import { requireActiveSubscription } from "./onboarding";
import { publicProductImageFields } from "./productImageStorage";
import { nowISTISOString } from "./istDate";

async function safeSaveSocialExport(supabase, values) {
    try {
        const { error } = await supabase.from("social_exports").insert(values);
        if (!error) return;
        const { client_id, content_type, ...fallback } = values;
        await supabase.from("social_exports").insert(fallback);
    } catch {}
}

async function loadProductForItem(supabase, userId, productId) {
    if (!productId) return null;
    const { data, error } = await supabase
        .from("products")
        .select("*")
        .eq("id", productId)
        .maybeSingle();
    if (error) throw error;
    if (!data || (data.user_id || data.client_id) !== userId) return null;
    return data;
}

export function resolveAutopilotFormat(item = {}) {
    const snapFormat = String(item?.product_snapshot?.format || "").toLowerCase();
    if (["post", "carousel", "story", "reel"].includes(snapFormat)) return snapFormat;
    if (String(item.content_type || "").toLowerCase() === "reel") return "reel";
    return "post";
}

export async function publishGrowthAutopilotItem({ supabase, userId, item }) {
    const access = await requireActiveSubscription(userId);
    if (!access.ok) throw new Error(access.error || "Active subscription or trial is required before publishing.");

    const format = resolveAutopilotFormat(item);
    const snapshot = item.product_snapshot || {};
    const product = await loadProductForItem(supabase, userId, item.product_id);
    const mockMode = process.env.NEXT_PUBLIC_META_MOCK_MODE === "true";

    const targetChannel = item.channel === "instagram"
        ? "instagram"
        : item.channel === "facebook_page"
            ? "facebook"
            : null;

    if (!targetChannel) {
        throw new Error("This item is manual. Copy the message and complete it outside ORVA.");
    }

    const { data: connection } = await supabase
        .from("social_connections")
        .select("external_account_id, access_token, status")
        .eq("user_id", userId)
        .eq("channel", targetChannel)
        .maybeSingle();

    if (!mockMode && connection?.status !== "connected") {
        throw new Error(
            targetChannel === "instagram"
                ? "Connect Instagram Business in Publish / Connections before publishing."
                : "Connect your Facebook Page in Publish / Connections before publishing."
        );
    }

    let result;
    const caption = String(item.caption || "").trim();

    if (format === "carousel") {
        const slideUrls = Array.isArray(snapshot.slideUrls) && snapshot.slideUrls.length >= 2
            ? snapshot.slideUrls
            : [];
        if (slideUrls.length < 2) {
            throw new Error("Scheduled carousel needs at least 2 slide images.");
        }
        result = targetChannel === "instagram"
            ? await publishCarouselToInstagram({ imageUrls: slideUrls, caption, connection, mockMode })
            : await publishCarouselToFacebookPage({ imageUrls: slideUrls, caption, connection, mockMode });
    } else if (format === "story") {
        const mediaUrl = snapshot.mediaUrl || snapshot.image_url || product?.cleaned_image_url || product?.image_url || "";
        const mediaKind = snapshot.mediaKind === "video" ? "video" : "image";
        if (!mediaUrl) throw new Error("Scheduled Story is missing its image or video.");
        result = targetChannel === "instagram"
            ? await publishStoryToInstagram({ mediaUrl, mediaKind, connection, mockMode })
            : await publishStoryToFacebookPage({ mediaUrl, mediaKind, caption, connection, mockMode });
    } else if (format === "reel") {
        const videoUrl = snapshot.videoUrl || snapshot.mediaUrl || product?.reel_video_url || "";
        if (!videoUrl) throw new Error("Scheduled Reel is missing a video URL.");
        const reelProduct = {
            id: product?.id || item.id,
            product_name: item.title || product?.product_name || "ORVA Reel",
            name: item.title || product?.name || "ORVA Reel",
            price: product?.price || snapshot.price || 0,
            reel_video_url: videoUrl,
            reel_caption: caption,
        };
        result = targetChannel === "instagram"
            ? await publishProductReelToInstagram({ product: reelProduct, connection, mockMode, caption })
            : await publishProductReelToFacebookPage({ product: reelProduct, connection, mockMode, caption });
    } else {
        // Standard Photo Post (works with linked product OR standalone uploaded photo)
        let publishProduct = product || {
            id: item.id,
            product_name: item.title || "ORVA Post",
            name: item.title || "ORVA Post",
            price: snapshot.price || 0,
            image_url: snapshot.mediaUrl || snapshot.image_url || "",
        };

        if (product) {
            publishProduct = await publicProductImageFields(product, { userId, productId: product.id });
            if (publishProduct.image_url !== product.image_url || publishProduct.cleaned_image_url !== product.cleaned_image_url) {
                await supabase
                    .from("products")
                    .update({
                        image_url: publishProduct.image_url,
                        cleaned_image_url: publishProduct.cleaned_image_url,
                        updated_at: nowISTISOString(),
                    })
                    .eq("id", product.id);
            }
        } else if (snapshot.mediaUrl || snapshot.image_url) {
            publishProduct.image_url = snapshot.mediaUrl || snapshot.image_url;
        }

        result = targetChannel === "instagram"
            ? await publishProductToInstagram({ product: publishProduct, connection, mockMode, caption, allowEmptyCaption: true })
            : await publishProductToFacebookPage({ product: publishProduct, connection, mockMode, caption, allowEmptyCaption: true });
    }

    await safeSaveSocialExport(supabase, {
        user_id: userId,
        client_id: userId,
        product_id: product?.id || null,
        channel: targetChannel === "instagram"
            ? (format === "reel" ? "instagram_reel" : "instagram")
            : (format === "reel" ? "facebook_reel" : "facebook_page"),
        content_type: format,
        status: "published",
        external_post_id: result.externalPostId || null,
        error_message: null,
    });

    if (product?.id) {
        await supabase
            .from("products")
            .update({
                last_promoted_at: nowISTISOString(),
                promotion_count: Number(product.promotion_count || 0) + 1,
                updated_at: nowISTISOString(),
            })
            .eq("id", product.id);
    }

    const { data: updated, error } = await supabase
        .from("growth_autopilot_items")
        .update({
            status: "published",
            published_at: nowISTISOString(),
            external_post_id: result.externalPostId || result.externalProductId || null,
            error_message: null,
            updated_at: nowISTISOString(),
        })
        .eq("id", item.id)
        .eq("user_id", userId)
        .select("*")
        .single();
    if (error) throw error;
    return updated;
}

export async function publishDueGrowthAutopilotItems(supabase, limit = 10, filterUserId = null) {
    let query = supabase
        .from("growth_autopilot_items")
        .select("*")
        .eq("posting_mode", "auto_post")
        .eq("automation_paused", false)
        .eq("status", "scheduled")
        .lte("scheduled_for", nowISTISOString())
        .order("scheduled_for", { ascending: true })
        .limit(limit);

    if (filterUserId) {
        query = query.eq("user_id", filterUserId);
    }

    const { data: items, error } = await query;

    if (error) {
        if (error.code === "42P01" || error.code === "42703") return [];
        throw error;
    }

    const results = [];
    for (const item of items || []) {
        // Atomically claim the scheduled row so concurrent cron + browser ticks never double-post
        const { data: claimed } = await supabase
            .from("growth_autopilot_items")
            .update({ status: "approved", updated_at: nowISTISOString() })
            .eq("id", item.id)
            .eq("status", "scheduled")
            .select("id")
            .maybeSingle();
        if (!claimed) continue;

        try {
            const updated = await publishGrowthAutopilotItem({ supabase, userId: item.user_id, item });
            results.push({ id: item.id, status: "published", item: updated });
        } catch (publishError) {
            await supabase
                .from("growth_autopilot_items")
                .update({
                    status: "failed",
                    error_message: publishError.message || "Could not auto-publish item.",
                    updated_at: nowISTISOString(),
                })
                .eq("id", item.id);
            results.push({ id: item.id, status: "failed", error: publishError.message || "Could not auto-publish item." });
        }
    }

    return results;
}
