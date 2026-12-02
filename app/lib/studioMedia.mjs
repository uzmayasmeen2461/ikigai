export function parseStudioPost(input) {
    if (!input || !["carousel", "story"].includes(input.format) ||
        !["instagram", "facebook"].includes(input.channel) ||
        (input.format === "story" && input.channel !== "instagram") ||
        typeof input.attemptId !== "string" || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(input.attemptId) ||
        typeof input.caption !== "string" || input.caption.length > 2200 || !Array.isArray(input.photos)) return null;
    const { photos, format } = input;
    if (format === "story" ? photos.length !== 1 : photos.length < 2 || photos.length > 8) return null;
    let size = 0;
    for (const photo of photos) {
        if (typeof photo !== "string" || photo.length > 900_000 || !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(photo)) return null;
        size += photo.length;
    }
    return size <= 3_600_000 ? input : null;
}

function mediaId(result) {
    if (!/^[\d_]+$/.test(result?.id || "")) throw new Error("Meta did not return a media ID.");
    return result.id;
}

export async function sendStudioPost({ channel, format, accountId, urls, caption, graph, waitUntilReady, beforePublish }) {
    if (channel === "facebook") {
        const attached = await Promise.all(urls.map(async (url) => ({
            media_fbid: mediaId(await graph(`${accountId}/photos`, { url, published: "false", temporary: "true" })),
        })));
        beforePublish();
        return mediaId(await graph(`${accountId}/feed`, { message: caption, attached_media: JSON.stringify(attached) }));
    }
    const media = `${accountId}/media`;
    let parent;
    if (format === "story") {
        parent = mediaId(await graph(media, { image_url: urls[0], media_type: "STORIES" }));
    } else {
        const children = await Promise.all(urls.map(async (image_url) => mediaId(await graph(media, {
            image_url, is_carousel_item: "true",
        }))));
        await Promise.all(children.map(waitUntilReady));
        parent = mediaId(await graph(media, { media_type: "CAROUSEL", children: children.join(","), caption }));
    }
    await waitUntilReady(parent);
    beforePublish();
    return mediaId(await graph(`${accountId}/media_publish`, { creation_id: parent }));
}
