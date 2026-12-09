import { v2 as cloudinary } from "cloudinary";

cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
});

export const META_VIDEO_DELIVERY_TRANSFORM = "f_mp4,vc_h264,ac_aac,c_limit,w_1080,h_1920,q_auto:good";

export function hasCloudinaryUploadConfig() {
    return Boolean(
        process.env.CLOUDINARY_CLOUD_NAME &&
            process.env.CLOUDINARY_API_KEY &&
            process.env.CLOUDINARY_API_SECRET
    );
}

/**
 * Generates a signed Cloudinary direct-upload payload for ANY video format or size.
 * Triggers async H.264/AAC 1080p MP4 eager transcoding so every phone camera video
 * (iPhone MOV/HEVC/HDR, Android 3GP/MKV/MP4, WebM, AVI, etc.) is 100% Meta/Instagram/Facebook ready.
 */
export function createSignedCloudinaryVideoUpload({ userId = "public", label = "orva-video" } = {}) {
    if (!hasCloudinaryUploadConfig()) {
        throw new Error("Cloudinary upload is not configured.");
    }

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    const safeUser = String(userId || "public").replace(/[^a-zA-Z0-9_-]+/g, "").slice(0, 48) || "public";
    const safeLabel = String(label || "orva-video")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 48) || "orva-video";
    const timestamp = Math.floor(Date.now() / 1000);
    const folder = `orva_videos/${safeUser}`;
    const publicId = `${safeLabel}-${Date.now()}`;
    const eager = META_VIDEO_DELIVERY_TRANSFORM;
    const eagerAsync = "true";

    const signature = cloudinary.utils.api_sign_request(
        {
            eager,
            eager_async: eagerAsync,
            folder,
            public_id: publicId,
            timestamp,
        },
        apiSecret
    );

    return {
        cloudName,
        apiKey,
        timestamp,
        signature,
        folder,
        publicId,
        eager,
        eagerAsync,
        deliveryTransform: META_VIDEO_DELIVERY_TRANSFORM,
        uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/video/upload`,
    };
}

export async function uploadToCloudinary(source, options = {}) {
    if (!hasCloudinaryUploadConfig()) {
        throw new Error("Cloudinary upload is not configured. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.");
    }

    const uploadSource = Buffer.isBuffer(source)
        ? `data:image/jpeg;base64,${source.toString("base64")}`
        : source;

    return new Promise((resolve, reject) => {
        cloudinary.uploader.upload(
            uploadSource,
            {
                folder: "whatsapp_catalog",
                resource_type: "image",
                transformation: [
                    { width: 1200, height: 1200, crop: "limit" },
                    { quality: "auto:good" },
                    { fetch_format: "jpg" },
                ],
                ...options,
            },
            (error, result) => {
                if (error) {
                    reject(new Error(`Cloudinary upload failed: ${error.message}`));
                    return;
                }

                resolve({
                    url: result.secure_url,
                    publicId: result.public_id,
                });
            }
        );
    });
}
