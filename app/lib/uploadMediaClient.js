"use client";

import { getAuthToken, supabase } from "./supabase";

const DIRECT_FALLBACK_MAX_BYTES = 3.8 * 1024 * 1024; // Stay safely under Vercel's 4.5MB serverless payload limit

function inferMime(file) {
    const raw = String(file?.type || "").toLowerCase().trim();
    if (raw === "video/mp4" || raw === "video/quicktime" || raw === "video/webm") return raw;
    if (raw === "video/x-m4v") return "video/mp4";
    const name = String(file?.name || "").toLowerCase();
    if (name.endsWith(".mov")) return "video/quicktime";
    if (name.endsWith(".webm")) return "video/webm";
    return "video/mp4";
}

/**
 * Uploads any video/reel file directly to Supabase Storage via a signed upload URL,
 * completely bypassing Vercel's 4.5 MB serverless body size limit.
 */
export async function uploadVideoFileDirect(file, { label = "", token = "" } = {}) {
    if (!file) throw new Error("Choose a video file to upload.");
    const authToken = token || await getAuthToken();
    const contentType = inferMime(file);

    // 1. Primary path: request a tiny signed upload URL and upload raw file straight to Supabase Storage
    const signRes = await fetch("/api/reels/upload-video/sign", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
            fileName: file.name || "orva-video.mp4",
            contentType,
            fileSize: file.size || 0,
            label: label || file.name || "orva-video",
        }),
    });

    const signData = await signRes.json().catch(() => ({}));

    if (signRes.ok && signData?.bucket && signData?.path && signData?.token && signData?.publicUrl) {
        const { error: uploadErr } = await supabase.storage
            .from(signData.bucket)
            .uploadToSignedUrl(signData.path, signData.token, file, {
                contentType: signData.contentType || contentType,
                upsert: true,
            });

        if (!uploadErr) {
            return { url: signData.publicUrl };
        }

        // Direct PUT fallback to signedUrl if client SDK helper hits a header/CORS quirk
        if (signData.signedUrl) {
            const putRes = await fetch(signData.signedUrl, {
                method: "PUT",
                headers: {
                    "Content-Type": signData.contentType || contentType,
                    "x-upsert": "true",
                },
                body: file,
            });
            if (putRes.ok) {
                return { url: signData.publicUrl };
            }
            const putText = await putRes.text().catch(() => "");
            throw new Error(putText || uploadErr.message || "Could not upload video to storage.");
        }

        throw new Error(uploadErr.message || "Could not upload video to storage.");
    }

    // 2. Fallback for small videos (< 3.8MB) through server route
    if ((file.size || 0) <= DIRECT_FALLBACK_MAX_BYTES) {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("label", label || file.name || "orva-video");
        const fallbackRes = await fetch("/api/reels/upload-video", {
            method: "POST",
            headers: { Authorization: `Bearer ${authToken}` },
            body: formData,
        });
        const fallbackData = await fallbackRes.json().catch(() => ({}));
        if (fallbackRes.ok && fallbackData?.url) {
            return { url: fallbackData.url };
        }
        throw new Error(fallbackData?.error || signData?.error || "Could not upload video file.");
    }

    throw new Error(signData?.error || "Could not prepare direct video upload. Please try again.");
}

function dataUrlToBlob(dataUrl = "") {
    const match = String(dataUrl).match(/^data:([^;]+);base64,(.+)$/);
    if (!match) return null;
    const mime = match[1] || "image/jpeg";
    const binary = atob(match[2]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
}

/**
 * Uploads an inline image data URL directly to Supabase Storage via a signed URL.
 * Falls back cleanly to the original dataUrl if signing is unavailable.
 */
export async function uploadImageDataUrlDirect(dataUrl, { label = "marketing", token = "" } = {}) {
    if (!dataUrl || !String(dataUrl).startsWith("data:image/")) return dataUrl || "";
    try {
        const blob = dataUrlToBlob(dataUrl);
        if (!blob) return dataUrl;
        const authToken = token || await getAuthToken();
        const ext = blob.type.includes("png") ? "png" : blob.type.includes("webp") ? "webp" : "jpg";
        const signRes = await fetch("/api/reels/upload-video/sign", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${authToken}`,
            },
            body: JSON.stringify({
                mediaKind: "image",
                fileName: `${label || "marketing"}.${ext}`,
                contentType: blob.type || "image/jpeg",
                fileSize: blob.size || 0,
                label: label || "marketing",
            }),
        });
        const signData = await signRes.json().catch(() => ({}));
        if (!signRes.ok || !signData?.bucket || !signData?.path || !signData?.token || !signData?.publicUrl) {
            return dataUrl;
        }
        const { error: uploadErr } = await supabase.storage
            .from(signData.bucket)
            .uploadToSignedUrl(signData.path, signData.token, blob, {
                contentType: signData.contentType || blob.type || "image/jpeg",
                upsert: true,
            });
        if (!uploadErr) return signData.publicUrl;
        if (signData.signedUrl) {
            const putRes = await fetch(signData.signedUrl, {
                method: "PUT",
                headers: {
                    "Content-Type": signData.contentType || blob.type || "image/jpeg",
                    "x-upsert": "true",
                },
                body: blob,
            });
            if (putRes.ok) return signData.publicUrl;
        }
        return dataUrl;
    } catch {
        return dataUrl;
    }
}

/**
 * Compresses large uploaded image data URLs cleanly so multi-item marketing campaigns
 * never exceed serverless JSON limits while staying crisp for Instagram & Facebook.
 */
export function compressImageFileToDataUrl(file, { maxDim = 1440, quality = 0.84 } = {}) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = reject;
        reader.onload = () => {
            const rawDataUrl = String(reader.result || "");
            const img = new window.Image();
            img.onload = () => {
                try {
                    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
                    const w = Math.max(1, Math.round((img.width || 1080) * scale));
                    const h = Math.max(1, Math.round((img.height || 1080) * scale));
                    const canvas = document.createElement("canvas");
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext("2d");
                    if (!ctx) return resolve(rawDataUrl);
                    ctx.fillStyle = "#FFFFFF";
                    ctx.fillRect(0, 0, w, h);
                    ctx.drawImage(img, 0, 0, w, h);
                    const compressed = canvas.toDataURL("image/jpeg", quality);
                    resolve(compressed.length < rawDataUrl.length ? compressed : rawDataUrl);
                } catch {
                    resolve(rawDataUrl);
                }
            };
            img.onerror = () => resolve(rawDataUrl);
            img.src = rawDataUrl;
        };
        reader.readAsDataURL(file);
    });
}
