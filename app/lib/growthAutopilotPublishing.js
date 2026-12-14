import {
    publishCarouselToFacebookPage,
    publishProductReelToFacebookPage,
    publishProductToFacebookPage,
    publishStoryToFacebookPage,
} from "./facebookPage";
import {
    checkAndPublishInstagramContainer,
    extractPendingInstagramContainerId,
    IG_CONTAINER_PREFIX,
    makePendingInstagramContainerId,
    publishCarouselToInstagram,
    publishProductReelToInstagram,
    publishProductToInstagram,
    publishStoryToInstagram,
} from "./instagramPublishing";
import { requireActiveSubscription } from "./onboarding";
import { publicProductImageFields } from "./productImageStorage";
import { nowISTISOString, toISTISOString } from "./istDate";

const STALE_LOCK_MS = 3 * 60 * 1000;
const CONTAINER_EXPIRY_MS = 25 * 60 * 1000;
const RUN_TIME_BUDGET_MS = 22 * 1000;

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

export async function publishGrowthAutopilotItem({ supabase, userId, item, allowAsyncPending = true }) {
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
        .select("external_account_id, external_account_name, access_token, status")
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
        const carouselProduct = product || {
            product_name: item.title || "",
            category: snapshot.category || "",
            price: snapshot.price || 0,
        };
        result = targetChannel === "instagram"
            ? await publishCarouselToInstagram({ imageUrls: slideUrls, caption, connection, mockMode, product: carouselProduct })
            : await publishCarouselToFacebookPage({ imageUrls: slideUrls, caption, connection, mockMode, product: carouselProduct });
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
            category: product?.category || snapshot.category || "",
            notes: product?.notes || product?.description || "",
            price: product?.price || snapshot.price || 0,
            reel_video_url: videoUrl,
            reel_caption: caption,
        };
        if (targetChannel === "instagram") {
            const existingContainerId = extractPendingInstagramContainerId(item.external_post_id);
            if (existingContainerId) {
                const checked = await checkAndPublishInstagramContainer({
                    containerId: existingContainerId,
                    connection,
                    mockMode,
                    contentType: "reel",
                    maxWaitMs: 3000,
                });
                if (checked.status === "processing") {
                    return { ...item, status: "approved", _processing: true };
                }
                result = { externalPostId: checked.externalPostId, mock: checked.mock };
            } else {
                result = await publishProductReelToInstagram({
                    product: reelProduct,
                    connection,
                    mockMode,
                    caption,
                    allowAsyncPending,
                    maxWaitMs: 5000,
                    onContainerCreated: async (containerId) => {
                        await supabase
                            .from("growth_autopilot_items")
                            .update({
                                status: "approved",
                                external_post_id: makePendingInstagramContainerId(containerId),
                                error_message: null,
                                updated_at: nowISTISOString(),
                            })
                            .eq("id", item.id)
                            .eq("user_id", userId);
                    },
                });
                if (result?.status === "processing") {
                    return {
                        ...item,
                        status: "approved",
                        external_post_id: makePendingInstagramContainerId(result.containerId),
                        _processing: true,
                    };
                }
            }
        } else {
            result = await publishProductReelToFacebookPage({ product: reelProduct, connection, mockMode, caption });
        }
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

async function recoverStuckAutopilotItems(supabase, filterUserId = null) {
    const staleLockCutoff = toISTISOString(new Date(Date.now() - STALE_LOCK_MS));
    const expiredContainerCutoff = toISTISOString(new Date(Date.now() - CONTAINER_EXPIRY_MS));

    let stuckQuery = supabase
        .from("growth_autopilot_items")
        .select("id, external_post_id, updated_at")
        .eq("posting_mode", "auto_post")
        .eq("automation_paused", false)
        .eq("status", "approved")
        .lte("updated_at", staleLockCutoff);
    if (filterUserId) stuckQuery = stuckQuery.eq("user_id", filterUserId);

    const { data: stuckRows, error } = await stuckQuery.limit(25);
    if (error || !stuckRows?.length) return 0;

    const resetIds = [];
    for (const row of stuckRows) {
        const ext = String(row.external_post_id || "");
        const isActiveContainer = ext.startsWith(IG_CONTAINER_PREFIX);
        if (!isActiveContainer) {
            resetIds.push(row.id);
        } else if (new Date(row.updated_at || 0).getTime() <= new Date(expiredContainerCutoff).getTime()) {
            resetIds.push(row.id);
        }
    }
    if (!resetIds.length) return 0;

    await supabase
        .from("growth_autopilot_items")
        .update({
            status: "scheduled",
            external_post_id: null,
            error_message: null,
            updated_at: nowISTISOString(),
        })
        .in("id", resetIds)
        .eq("status", "approved");
    return resetIds.length;
}

export async function publishDueGrowthAutopilotItems(supabase, limit = 6, filterUserId = null) {
    const deadlineMs = Date.now() + RUN_TIME_BUDGET_MS;

    await recoverStuckAutopilotItems(supabase, filterUserId).catch(() => 0);

    const results = [];

    // 1. Finalize any active Instagram containers first
    let containerQuery = supabase
        .from("growth_autopilot_items")
        .select("*")
        .eq("posting_mode", "auto_post")
        .eq("automation_paused", false)
        .eq("status", "approved")
        .like("external_post_id", `${IG_CONTAINER_PREFIX}%`)
        .order("updated_at", { ascending: true })
        .limit(limit);
    if (filterUserId) containerQuery = containerQuery.eq("user_id", filterUserId);

    const { data: containerItems, error: containerErr } = await containerQuery;
    if (containerErr && containerErr.code !== "42P01" && containerErr.code !== "42703") {
        throw containerErr;
    }

    for (const item of containerItems || []) {
        if (Date.now() > deadlineMs) break;
        try {
            const updated = await publishGrowthAutopilotItem({ supabase, userId: item.user_id, item, allowAsyncPending: true });
            results.push({ id: item.id, status: updated?._processing ? "processing" : "published", item: updated });
        } catch (publishError) {
            await supabase
                .from("growth_autopilot_items")
                .update({
                    status: "failed",
                    external_post_id: null,
                    error_message: publishError.message || "Could not finish publishing Instagram Reel.",
                    updated_at: nowISTISOString(),
                })
                .eq("id", item.id);
            results.push({ id: item.id, status: "failed", error: publishError.message || "Could not finish auto-publish item." });
        }
    }

    // 2. Process newly due scheduled items within time budget
    const remainingSlots = Math.max(0, limit - results.length);
    if (remainingSlots <= 0 || Date.now() >= deadlineMs) return results;

    let query = supabase
        .from("growth_autopilot_items")
        .select("*")
        .eq("posting_mode", "auto_post")
        .eq("automation_paused", false)
        .eq("status", "scheduled")
        .lte("scheduled_for", nowISTISOString())
        .order("scheduled_for", { ascending: true })
        .limit(remainingSlots);

    if (filterUserId) {
        query = query.eq("user_id", filterUserId);
    }

    const { data: items, error } = await query;

    if (error) {
        if (error.code === "42P01" || error.code === "42703") return results;
        throw error;
    }

    for (const item of items || []) {
        if (Date.now() > deadlineMs) break;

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
            const updated = await publishGrowthAutopilotItem({ supabase, userId: item.user_id, item, allowAsyncPending: true });
            results.push({ id: item.id, status: updated?._processing ? "processing" : "published", item: updated });
        } catch (publishError) {
            await supabase
                .from("growth_autopilot_items")
                .update({
                    status: "failed",
                    external_post_id: null,
                    error_message: publishError.message || "Could not auto-publish item.",
                    updated_at: nowISTISOString(),
                })
                .eq("id", item.id);
            results.push({ id: item.id, status: "failed", error: publishError.message || "Could not auto-publish item." });
        }
    }

    return results;
}
