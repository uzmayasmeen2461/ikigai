import { buildInstagramCaption, buildReelContent } from "./inventory";
import { buildInstagramAltText, optimizeSocialCaptionForSeo } from "./socialSeo";

export const instagramPermissionMessage = "Instagram publishing requires an Instagram professional account plus instagram_business_basic and instagram_business_content_publish permissions. Reconnect Instagram after enabling these permissions.";
export const IG_CONTAINER_PREFIX = "ig_container:";

export function makePendingInstagramContainerId(containerId = "") {
    const clean = String(containerId || "").trim();
    return clean ? `${IG_CONTAINER_PREFIX}${clean}` : "";
}

export function extractPendingInstagramContainerId(value = "") {
    const text = String(value || "").trim();
    return text.startsWith(IG_CONTAINER_PREFIX) ? text.slice(IG_CONTAINER_PREFIX.length).trim() : "";
}

function graphVersion() {
    return process.env.INSTAGRAM_GRAPH_VERSION || process.env.META_GRAPH_VERSION || "v22.0";
}

function graphBaseUrl() {
    return `https://graph.instagram.com/${graphVersion()}`;
}

function mockExternalPostId(productId) {
    return `mock-instagram-${String(productId || Date.now()).replace(/[^a-z0-9]/gi, "").slice(-12)}`;
}

async function graphPost(path, params) {
    const response = await fetch(`${graphBaseUrl()}/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: params.toString(),
        cache: "no-store",
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.error) {
        throw new Error(`${instagramPermissionMessage} ${result.error?.message || "Meta could not publish this Instagram post."}`);
    }
    return result;
}

async function graphGet(path, params) {
    const response = await fetch(`${graphBaseUrl()}/${path}?${params.toString()}`, {
        cache: "no-store",
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.error) {
        throw new Error(`${instagramPermissionMessage} ${result.error?.message || "Meta could not verify this Instagram account."}`);
    }
    return result;
}

function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForInstagramMediaContainer({ containerId, accessToken, maxAttempts = 4, contentType = "media", delays = [1500, 2000, 2500, 3000] }) {
    if (!containerId) {
        throw new Error(`${instagramPermissionMessage} Instagram did not return a media container ID.`);
    }

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        const status = await graphGet(containerId, new URLSearchParams({
            fields: "status_code,status",
            access_token: accessToken,
        }));

        if (status.status_code === "FINISHED" || status.status_code === "PUBLISHED") return status;
        if (status.status_code === "ERROR") {
            const detail = status.status ? ` (${status.status})` : "";
            const hint = contentType === "reel"
                ? "Check that the MP4 uses H.264/AAC and a public URL."
                : "Check that the product image URL is public and uses JPEG or PNG.";
            throw new Error(`Instagram could not process this ${contentType}${detail}. ${hint}`);
        }
        if (status.status_code === "EXPIRED") {
            throw new Error(`Instagram media processing expired. Please retry publishing this ${contentType}.`);
        }

        if (attempt < maxAttempts - 1) {
            await wait(delays[attempt] || 3000);
        }
    }

    throw new Error(`Instagram is still processing this ${contentType}. Please try publishing again in a minute.`);
}

async function createImageContainerWithSeoAlt({ instagramAccountId, accessToken, imageUrl, caption = "", isCarouselItem = false, altText = "" }) {
    const buildParams = (includeAlt) => {
        const params = new URLSearchParams({
            image_url: imageUrl,
            access_token: accessToken,
        });
        if (isCarouselItem) {
            params.set("is_carousel_item", "true");
        } else if (caption) {
            params.set("caption", caption);
        }
        if (includeAlt && altText) {
            params.set("alt_text", altText);
        }
        return params;
    };

    try {
        return await graphPost(`${instagramAccountId}/media`, buildParams(Boolean(altText)));
    } catch (error) {
        if (altText && /alt_text|unknown|unsupported|invalid parameter/i.test(String(error?.message || ""))) {
            return graphPost(`${instagramAccountId}/media`, buildParams(false));
        }
        throw error;
    }
}

/**
 * Phase 1 (non-blocking, ~1-2s): Uploads a Reel video URL to Instagram and returns its container ID.
 */
export async function createInstagramReelContainer({ product, connection, mockMode = false, caption: captionOverride = "", businessName = "" }) {
    const rawCaption = String(captionOverride || "").trim() || buildInstagramReelCaption(product);
    const resolvedBusiness = businessName || connection?.external_account_name || product?.business_name || "";
    const caption = optimizeSocialCaptionForSeo({
        caption: rawCaption,
        product,
        businessName: resolvedBusiness,
        platform: "instagram",
        format: "reel",
    });
    if (mockMode) {
        return { externalPostId: `${mockExternalPostId(product.id)}-reel`, caption, mock: true };
    }

    const instagramAccountId = connection?.external_account_id;
    const accessToken = connection?.access_token;
    const videoUrl = product.reel_video_url;
    if (!instagramAccountId || !accessToken) throw new Error(`${instagramPermissionMessage} Connect Instagram Business before publishing.`);
    if (!videoUrl || videoUrl.startsWith("data:") || videoUrl.startsWith("blob:")) {
        throw new Error("Instagram Reel publishing requires a publicly accessible product video URL before publishing.");
    }

    const container = await graphPost(`${instagramAccountId}/media`, new URLSearchParams({
        media_type: "REELS",
        video_url: videoUrl,
        caption,
        access_token: accessToken,
    }));
    if (!container.id) {
        throw new Error(`${instagramPermissionMessage} Instagram did not return a Reel container ID.`);
    }
    return { containerId: container.id, caption, mock: false };
}

/**
 * Phase 2 (non-blocking, <= maxWaitMs): Checks an existing Instagram container and publishes it
 * as soon as Meta reports FINISHED. Returns { status: "processing" } without throwing if Meta is still transcoding.
 */
export async function checkAndPublishInstagramContainer({
    containerId,
    connection,
    mockMode = false,
    contentType = "reel",
    maxWaitMs = 5000,
}) {
    if (mockMode) {
        return { status: "published", externalPostId: `mock-ig-${containerId}`, mock: true };
    }

    const instagramAccountId = connection?.external_account_id;
    const accessToken = connection?.access_token;
    if (!instagramAccountId || !accessToken) {
        throw new Error(`${instagramPermissionMessage} Connect Instagram Business before publishing.`);
    }
    if (!containerId) {
        throw new Error("Missing Instagram media container ID.");
    }

    const deadline = Date.now() + Math.max(0, Number(maxWaitMs || 0));
    while (true) {
        const status = await graphGet(containerId, new URLSearchParams({
            fields: "status_code,status",
            access_token: accessToken,
        }));

        if (status.status_code === "PUBLISHED") {
            return { status: "published", externalPostId: containerId, mock: false };
        }
        if (status.status_code === "FINISHED") {
            const published = await graphPost(`${instagramAccountId}/media_publish`, new URLSearchParams({
                creation_id: containerId,
                access_token: accessToken,
            }));
            if (!published.id) {
                throw new Error(`${instagramPermissionMessage} Instagram did not return a published ${contentType} ID.`);
            }
            return { status: "published", externalPostId: published.id, mock: false };
        }
        if (status.status_code === "ERROR") {
            const detail = status.status ? ` (${status.status})` : "";
            throw new Error(`Instagram could not process this ${contentType}${detail}.`);
        }
        if (status.status_code === "EXPIRED") {
            throw new Error(`Instagram media container expired before publishing. Retry to re-upload.`);
        }

        const remaining = deadline - Date.now();
        if (remaining < 1500) {
            return { status: "processing", containerId, mock: false };
        }
        await wait(Math.min(2500, remaining));
    }
}

export async function verifyInstagramConnection({ connection, mockMode = false }) {
    if (mockMode) {
        return {
            id: "mock-instagram-business",
            username: "orva",
            account_type: "BUSINESS",
            media_count: 0,
            mock: true,
        };
    }

    const instagramAccountId = connection?.external_account_id;
    const accessToken = connection?.access_token;
    if (!instagramAccountId || !accessToken) {
        throw new Error(`${instagramPermissionMessage} Connect Instagram Business before verifying.`);
    }

    return graphGet(instagramAccountId, new URLSearchParams({
        fields: "id,username,media_count",
        access_token: accessToken,
    }));
}

export async function publishProductToInstagram({ product, connection, mockMode = false, caption: captionOverride = "", allowEmptyCaption = false, businessName = "" }) {
    const rawCaption = String(captionOverride || "").trim() || (allowEmptyCaption ? "" : buildInstagramCaption(product));
    const resolvedBusiness = businessName || connection?.external_account_name || product?.business_name || "";
    const caption = optimizeSocialCaptionForSeo({
        caption: rawCaption,
        product,
        businessName: resolvedBusiness,
        platform: "instagram",
        format: "post",
        allowEmptyCaption,
    });
    const altText = buildInstagramAltText({ product, caption, businessName: resolvedBusiness });
    if (mockMode) return { externalPostId: mockExternalPostId(product.id), caption, altText, mock: true };

    const instagramAccountId = connection?.external_account_id;
    const accessToken = connection?.access_token;
    const imageUrl = product.cleaned_image_url || product.image_url;
    if (!instagramAccountId || !accessToken) throw new Error(`${instagramPermissionMessage} Connect Instagram Business before publishing.`);
    if (!imageUrl || imageUrl.startsWith("data:")) throw new Error("Instagram requires a publicly accessible product image URL before publishing.");

    const container = await createImageContainerWithSeoAlt({
        instagramAccountId,
        accessToken,
        imageUrl,
        caption,
        altText,
    });
    if (!container.id) throw new Error(`${instagramPermissionMessage} Instagram did not return a media container ID.`);
    await waitForInstagramMediaContainer({ containerId: container.id, accessToken, contentType: "post" });
    const published = await graphPost(`${instagramAccountId}/media_publish`, new URLSearchParams({
        creation_id: container.id,
        access_token: accessToken,
    }));
    if (!published.id) throw new Error(`${instagramPermissionMessage} Instagram did not return a published post ID.`);
    return { externalPostId: published.id, caption, altText, mock: false };
}

export function buildInstagramReelCaption(product = {}) {
    const generated = buildReelContent(product);
    return [
        product.reel_hook || generated.reel_hook,
        product.reel_caption || generated.reel_caption,
        product.reel_cta || generated.reel_cta,
        product.reel_hashtags || generated.reel_hashtags,
    ].filter(Boolean).join("\n\n");
}

export async function publishProductReelToInstagram({
    product,
    connection,
    mockMode = false,
    caption: captionOverride = "",
    businessName = "",
    allowAsyncPending = false,
    maxWaitMs = 5000,
    onContainerCreated = null,
}) {
    const created = await createInstagramReelContainer({ product, connection, mockMode, caption: captionOverride, businessName });
    if (created.mock) return created;

    if (typeof onContainerCreated === "function") {
        await onContainerCreated(created.containerId);
    }

    if (allowAsyncPending) {
        const checked = await checkAndPublishInstagramContainer({
            containerId: created.containerId,
            connection,
            mockMode,
            contentType: "reel",
            maxWaitMs,
        });
        if (checked.status === "processing") {
            return { status: "processing", containerId: created.containerId, caption: created.caption, mock: false };
        }
        return { externalPostId: checked.externalPostId, caption: created.caption, mock: false };
    }

    await waitForInstagramMediaContainer({
        containerId: created.containerId,
        accessToken: connection?.access_token,
        contentType: "reel",
        maxAttempts: 6,
        delays: [2000, 3000, 4000, 5000, 5000, 5000],
    });
    const published = await graphPost(`${connection?.external_account_id}/media_publish`, new URLSearchParams({
        creation_id: created.containerId,
        access_token: connection?.access_token,
    }));
    if (!published.id) throw new Error(`${instagramPermissionMessage} Instagram did not return a published reel ID.`);
    return { externalPostId: published.id, caption: created.caption, mock: false };
}

export async function publishCarouselToInstagram({ imageUrls = [], caption = "", connection, mockMode = false, product = {}, businessName = "" }) {
    const cleanUrls = (imageUrls || []).filter((url) => typeof url === "string" && url.trim()).slice(0, 10);
    if (cleanUrls.length < 2) {
        throw new Error("Select at least 2 images to publish an Instagram Carousel.");
    }
    const resolvedBusiness = businessName || connection?.external_account_name || product?.business_name || "";
    const cleanCaption = optimizeSocialCaptionForSeo({
        caption: String(caption || "").trim(),
        product,
        businessName: resolvedBusiness,
        platform: "instagram",
        format: "carousel",
    });
    if (mockMode) {
        return { externalPostId: `${mockExternalPostId(Date.now())}-carousel`, caption: cleanCaption, mock: true };
    }

    const instagramAccountId = connection?.external_account_id;
    const accessToken = connection?.access_token;
    if (!instagramAccountId || !accessToken) {
        throw new Error(`${instagramPermissionMessage} Connect Instagram Business before publishing.`);
    }

    const invalidUrl = cleanUrls.find((url) => url.startsWith("data:") || url.startsWith("blob:"));
    if (invalidUrl) {
        throw new Error("Instagram Carousel requires publicly accessible HTTPS image URLs.");
    }

    const childIds = [];
    for (let index = 0; index < cleanUrls.length; index += 1) {
        const imageUrl = cleanUrls[index];
        const slideAlt = buildInstagramAltText({
            product,
            caption: cleanCaption,
            businessName: resolvedBusiness,
            slideIndex: index + 1,
            totalSlides: cleanUrls.length,
        });
        const child = await createImageContainerWithSeoAlt({
            instagramAccountId,
            accessToken,
            imageUrl,
            isCarouselItem: true,
            altText: slideAlt,
        });
        if (!child.id) {
            throw new Error("Instagram did not return an item ID for one of the carousel slides.");
        }
        await waitForInstagramMediaContainer({ containerId: child.id, accessToken, contentType: "carousel slide" });
        childIds.push(child.id);
    }

    const carouselParams = new URLSearchParams({
        media_type: "CAROUSEL",
        children: childIds.join(","),
        access_token: accessToken,
    });
    if (cleanCaption) carouselParams.set("caption", cleanCaption);

    const carouselContainer = await graphPost(`${instagramAccountId}/media`, carouselParams);
    await waitForInstagramMediaContainer({ containerId: carouselContainer.id, accessToken, contentType: "carousel" });

    const published = await graphPost(`${instagramAccountId}/media_publish`, new URLSearchParams({
        creation_id: carouselContainer.id,
        access_token: accessToken,
    }));
    if (!published.id) throw new Error(`${instagramPermissionMessage} Instagram did not return a published carousel ID.`);
    return { externalPostId: published.id, caption: cleanCaption, mock: false };
}

export async function publishStoryToInstagram({ mediaUrl = "", mediaKind = "image", connection, mockMode = false }) {
    if (!mediaUrl) throw new Error("Choose or design a Story image or video before publishing.");
    if (mockMode) {
        return { externalPostId: `${mockExternalPostId(Date.now())}-story`, mock: true };
    }

    const instagramAccountId = connection?.external_account_id;
    const accessToken = connection?.access_token;
    if (!instagramAccountId || !accessToken) {
        throw new Error(`${instagramPermissionMessage} Connect Instagram Business before publishing a Story.`);
    }
    if (mediaUrl.startsWith("data:") || mediaUrl.startsWith("blob:")) {
        throw new Error("Instagram Story publishing requires a publicly accessible HTTPS media URL.");
    }

    const params = new URLSearchParams({
        media_type: "STORIES",
        access_token: accessToken,
    });
    if (mediaKind === "video") {
        params.set("video_url", mediaUrl);
    } else {
        params.set("image_url", mediaUrl);
    }

    const container = await graphPost(`${instagramAccountId}/media`, params);
    await waitForInstagramMediaContainer({
        containerId: container.id,
        accessToken,
        contentType: mediaKind === "video" ? "story video" : "story",
    });

    const published = await graphPost(`${instagramAccountId}/media_publish`, new URLSearchParams({
        creation_id: container.id,
        access_token: accessToken,
    }));
    if (!published.id) throw new Error(`${instagramPermissionMessage} Instagram did not return a published Story ID.`);
    return { externalPostId: published.id, mock: false };
}
