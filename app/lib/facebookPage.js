import { buildFacebookPageCaption } from "./inventory";
import { buildFacebookVideoTitle, optimizeSocialCaptionForSeo } from "./socialSeo";

export const facebookPagePermissionMessage = "Facebook Page publishing requires pages_manage_posts, pages_read_engagement, and pages_show_list. Please update Meta Login permissions and reconnect.";
const facebookAmbiguousPublishMessage = "Facebook accepted the publish request but returned a delayed confirmation warning. Please check your Facebook Page; the post may already be live.";

function facebookGraphVersion() {
    return process.env.META_GRAPH_VERSION || "v22.0";
}

function mockExternalPostId(productId) {
    return `mock-facebook-page-${String(productId || Date.now()).replace(/[^a-z0-9]/gi, "").slice(-12)}`;
}

function isPermissionError(error = {}) {
    const message = String(error.message || "").toLowerCase();
    return error.code === 10 || error.code === 200 || message.includes("permission") || message.includes("permissions");
}

function isAmbiguousPublishError(error = {}) {
    const message = String(error.message || "").toLowerCase();
    return message.includes("please reduce the amount of data") || message.includes("reduce the amount of data");
}

function facebookGraphErrorMessage(error = {}, fallback = "Meta could not publish this product.") {
    const detail = error.message || fallback;
    if (isPermissionError(error)) return `${facebookPagePermissionMessage} ${detail}`;
    return `${fallback} ${detail}`;
}

async function graphPost(url, params) {
    const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: params.toString(),
        cache: "no-store",
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.error) {
        const graphError = result.error || {};
        const error = new Error(facebookGraphErrorMessage(graphError));
        error.metaCode = graphError.code;
        error.metaSubcode = graphError.error_subcode;
        error.metaMessage = graphError.message;
        error.ambiguousPublish = isAmbiguousPublishError(graphError);
        throw error;
    }
    return result;
}

export async function publishProductToFacebookPage({ product, connection, mockMode = false, caption: captionOverride = "", allowEmptyCaption = false, businessName = "" }) {
    const rawCaption = String(captionOverride || "").trim() || (allowEmptyCaption ? "" : buildFacebookPageCaption(product));
    const resolvedBusiness = businessName || connection?.external_account_name || product?.business_name || "";
    const caption = optimizeSocialCaptionForSeo({
        caption: rawCaption,
        product,
        businessName: resolvedBusiness,
        platform: "facebook",
        format: "post",
        allowEmptyCaption,
    });
    if (mockMode) {
        return { externalPostId: mockExternalPostId(product.id), caption, mock: true };
    }

    const pageId = connection?.external_account_id;
    const pageAccessToken = connection?.access_token;
    if (!pageId || !pageAccessToken) {
        throw new Error(`${facebookPagePermissionMessage} Reconnect Facebook so ORVA can securely load your Page access token.`);
    }

    const imageUrl = product.cleaned_image_url || product.image_url;
    const params = new URLSearchParams({ access_token: pageAccessToken });
    let endpoint = "feed";
    if (imageUrl) {
        endpoint = "photos";
        params.set("url", imageUrl);
        params.set("caption", caption);
    } else {
        params.set("message", caption);
    }

    try {
        const result = await graphPost(`https://graph.facebook.com/${facebookGraphVersion()}/${pageId}/${endpoint}`, params);
        return { externalPostId: result.post_id || result.id, caption, mock: false };
    } catch (error) {
        if (error.ambiguousPublish) {
            return {
                externalPostId: `facebook-page-confirmation-pending-${mockExternalPostId(product.id)}`,
                caption,
                mock: false,
                warning: facebookAmbiguousPublishMessage,
            };
        }
        throw error;
    }
}

export async function publishProductReelToFacebookPage({ product, connection, mockMode = false, caption: captionOverride = "", businessName = "" }) {
    const rawCaption = String(captionOverride || "").trim() || [
        product.reel_hook,
        product.reel_caption || buildFacebookPageCaption(product),
        product.reel_cta,
        product.reel_hashtags,
    ].filter(Boolean).join("\n\n");
    const resolvedBusiness = businessName || connection?.external_account_name || product?.business_name || "";
    const caption = optimizeSocialCaptionForSeo({
        caption: rawCaption,
        product,
        businessName: resolvedBusiness,
        platform: "facebook",
        format: "reel",
    });
    const seoTitle = buildFacebookVideoTitle({
        product,
        caption,
        businessName: resolvedBusiness,
    });

    if (mockMode) {
        return { externalPostId: `${mockExternalPostId(product.id)}-reel`, caption, title: seoTitle, mock: true };
    }

    const pageId = connection?.external_account_id;
    const pageAccessToken = connection?.access_token;
    if (!pageId || !pageAccessToken) {
        throw new Error(`${facebookPagePermissionMessage} Reconnect Facebook so ORVA can securely load your Page access token.`);
    }
    if (!product.reel_video_url || product.reel_video_url.startsWith("data:") || product.reel_video_url.startsWith("blob:")) {
        throw new Error("Facebook Reel publishing requires a publicly accessible product video URL before publishing.");
    }

    const params = new URLSearchParams({
        access_token: pageAccessToken,
        file_url: product.reel_video_url,
        description: caption,
    });
    if (seoTitle) {
        params.set("title", seoTitle);
    }

    const result = await graphPost(`https://graph.facebook.com/${facebookGraphVersion()}/${pageId}/videos`, params);
    return { externalPostId: result.id, caption, title: seoTitle, mock: false };
}

export async function publishCarouselToFacebookPage({ imageUrls = [], caption = "", connection, mockMode = false, product = {}, businessName = "" }) {
    const cleanUrls = (imageUrls || []).filter((url) => typeof url === "string" && url.trim()).slice(0, 10);
    if (cleanUrls.length < 2) {
        throw new Error("Select at least 2 images to publish a Facebook multi-photo carousel post.");
    }
    const resolvedBusiness = businessName || connection?.external_account_name || product?.business_name || "";
    const cleanCaption = optimizeSocialCaptionForSeo({
        caption: String(caption || "").trim(),
        product,
        businessName: resolvedBusiness,
        platform: "facebook",
        format: "carousel",
    });
    if (mockMode) {
        return { externalPostId: `${mockExternalPostId(Date.now())}-carousel`, caption: cleanCaption, mock: true };
    }

    const pageId = connection?.external_account_id;
    const pageAccessToken = connection?.access_token;
    if (!pageId || !pageAccessToken) {
        throw new Error(`${facebookPagePermissionMessage} Reconnect Facebook so ORVA can securely load your Page access token.`);
    }

    const photoIds = [];
    for (const imageUrl of cleanUrls) {
        const uploadParams = new URLSearchParams({
            access_token: pageAccessToken,
            url: imageUrl,
            published: "false",
        });
        const uploaded = await graphPost(`https://graph.facebook.com/${facebookGraphVersion()}/${pageId}/photos`, uploadParams);
        if (!uploaded.id) throw new Error("Facebook could not upload one of the carousel images.");
        photoIds.push(uploaded.id);
    }

    const feedParams = new URLSearchParams({
        access_token: pageAccessToken,
        message: cleanCaption,
    });
    photoIds.forEach((photoId, index) => {
        feedParams.set(`attached_media[${index}]`, JSON.stringify({ media_fbid: photoId }));
    });

    const result = await graphPost(`https://graph.facebook.com/${facebookGraphVersion()}/${pageId}/feed`, feedParams);
    return { externalPostId: result.id || result.post_id, caption: cleanCaption, mock: false };
}

export async function publishStoryToFacebookPage({ mediaUrl = "", mediaKind = "image", caption = "", connection, mockMode = false }) {
    if (!mediaUrl) throw new Error("Choose or design a Story image before publishing to Facebook.");
    if (mockMode) {
        return { externalPostId: `${mockExternalPostId(Date.now())}-story`, mock: true };
    }

    const pageId = connection?.external_account_id;
    const pageAccessToken = connection?.access_token;
    if (!pageId || !pageAccessToken) {
        throw new Error(`${facebookPagePermissionMessage} Reconnect Facebook so ORVA can securely load your Page access token.`);
    }

    if (mediaKind === "video") {
        const resolvedBusiness = connection?.external_account_name || "";
        const seoCaption = optimizeSocialCaptionForSeo({
            caption: String(caption || "").trim(),
            businessName: resolvedBusiness,
            platform: "facebook",
            format: "reel",
            allowEmptyCaption: true,
        });
        const seoTitle = buildFacebookVideoTitle({ caption: seoCaption, businessName: resolvedBusiness });
        const params = new URLSearchParams({
            access_token: pageAccessToken,
            file_url: mediaUrl,
            description: seoCaption,
        });
        if (seoTitle) params.set("title", seoTitle);
        const result = await graphPost(`https://graph.facebook.com/${facebookGraphVersion()}/${pageId}/videos`, params);
        return { externalPostId: result.id, mock: false };
    }

    const uploadParams = new URLSearchParams({
        access_token: pageAccessToken,
        url: mediaUrl,
        published: "false",
    });
    const uploaded = await graphPost(`https://graph.facebook.com/${facebookGraphVersion()}/${pageId}/photos`, uploadParams);
    if (!uploaded.id) throw new Error("Facebook could not upload the Story photo.");

    const storyParams = new URLSearchParams({
        access_token: pageAccessToken,
        photo_id: uploaded.id,
    });
    const storyResult = await graphPost(`https://graph.facebook.com/${facebookGraphVersion()}/${pageId}/photo_stories`, storyParams);
    return { externalPostId: storyResult.post_id || storyResult.id || uploaded.id, mock: false };
}
