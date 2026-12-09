"use client";

import { getAuthToken, supabase } from "./supabase";

const DIRECT_FALLBACK_MAX_BYTES = 3.8 * 1024 * 1024; // Stay safely under Vercel's 4.5MB serverless payload limit
const CLOUDINARY_CHUNK_BYTES = 15 * 1024 * 1024; // 15MB chunks (Cloudinary requires >= 5MB chunks)

const VIDEO_EXT_RE = /\.(mp4|mov|webm|m4v|mkv|avi|3gp|3g2|mpeg|mpg|ogv|ogg|wmv|flv|ts|mts|m2ts|vob|hevc|h264|h265)$/i;
const IMAGE_EXT_RE = /\.(jpg|jpeg|jfif|png|webp|heic|heif|avif|gif|bmp|tiff|tif)$/i;

export function isAnyVideoFile(file) {
    if (!file) return false;
    if (String(file.type || "").toLowerCase().startsWith("video/")) return true;
    return VIDEO_EXT_RE.test(String(file.name || ""));
}

export function isAnyImageFile(file) {
    if (!file) return false;
    if (String(file.type || "").toLowerCase().startsWith("image/")) return true;
    return IMAGE_EXT_RE.test(String(file.name || ""));
}

function inferMime(file) {
    const raw = String(file?.type || "").toLowerCase().trim();
    if (raw.startsWith("video/")) return raw === "video/x-m4v" ? "video/mp4" : raw;
    const name = String(file?.name || "").toLowerCase();
    if (name.endsWith(".mov")) return "video/quicktime";
    if (name.endsWith(".webm")) return "video/webm";
    if (name.endsWith(".mkv")) return "video/x-matroska";
    if (name.endsWith(".avi")) return "video/x-msvideo";
    if (name.endsWith(".3gp")) return "video/3gpp";
    if (name.endsWith(".3g2")) return "video/3gpp2";
    if (name.endsWith(".ogv") || name.endsWith(".ogg")) return "video/ogg";
    if (name.endsWith(".mpeg") || name.endsWith(".mpg")) return "video/mpeg";
    return "video/mp4";
}

function buildCloudinaryMetaVideoUrl(cfg, uploaded) {
    const publicId = String(uploaded?.public_id || "").replace(/\.[^./]+$/, "");
    if (!publicId || !cfg?.cloudName) return uploaded?.secure_url || "";
    const versionPart = uploaded?.version ? `v${uploaded.version}/` : "";
    const transform = cfg.deliveryTransform || "f_mp4,vc_h264,ac_aac,c_limit,w_1080,h_1920,q_auto:good";
    return `https://res.cloudinary.com/${cfg.cloudName}/video/upload/${transform}/${versionPart}${publicId}.mp4`;
}

function buildCloudinaryFormData(fileChunk, cfg, fileName = "orva-video.mp4") {
    const formData = new FormData();
    formData.append("file", fileChunk, fileName);
    formData.append("api_key", cfg.apiKey);
    formData.append("timestamp", String(cfg.timestamp));
    formData.append("signature", cfg.signature);
    if (cfg.folder) formData.append("folder", cfg.folder);
    if (cfg.publicId) formData.append("public_id", cfg.publicId);
    if (cfg.eager) formData.append("eager", cfg.eager);
    if (cfg.eagerAsync) formData.append("eager_async", cfg.eagerAsync);
    return formData;
}

function postWithProgress(url, formData, headers = {}, onChunkProgress = null) {
    return new Promise((resolve, reject) => {
        if (typeof XMLHttpRequest === "undefined") {
            fetch(url, { method: "POST", headers, body: formData })
                .then(async (res) => {
                    const data = await res.json().catch(() => ({}));
                    resolve({ ok: res.ok, status: res.status, data });
                })
                .catch(reject);
            return;
        }

        const xhr = new XMLHttpRequest();
        xhr.open("POST", url, true);
        Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));
        if (xhr.upload && typeof onChunkProgress === "function") {
            xhr.upload.onprogress = (evt) => {
                if (evt.lengthComputable && evt.total > 0) {
                    onChunkProgress(evt.loaded / evt.total);
                }
            };
        }
        xhr.onload = () => {
            let data = {};
            try {
                data = JSON.parse(xhr.responseText || "{}");
            } catch {
                data = {};
            }
            resolve({ ok: xhr.status >= 200 && xhr.status < 300, status: xhr.status, data });
        };
        xhr.onerror = () => reject(new Error("Network error while uploading video."));
        xhr.send(formData);
    });
}

async function uploadToCloudinaryDirect(file, cfg, onProgress = null) {
    const report = (pct) => {
        if (typeof onProgress === "function") onProgress(Math.max(1, Math.min(99, Math.round(pct))));
    };
    const fileName = file.name || "orva-video.mp4";

    if ((file.size || 0) <= CLOUDINARY_CHUNK_BYTES) {
        const formData = buildCloudinaryFormData(file, cfg, fileName);
        const res = await postWithProgress(cfg.uploadUrl, formData, {}, (ratio) => report(5 + ratio * 90));
        if (!res.ok) {
            const msg = res.data?.error?.message || `Cloudinary upload failed (${res.status}).`;
            const err = new Error(msg);
            err.isSizeLimit = /file size too large|maximum is/i.test(msg);
            throw err;
        }
        report(100);
        return buildCloudinaryMetaVideoUrl(cfg, res.data);
    }

    // Large camera video (> 15MB): chunked direct upload to Cloudinary
    const uniqueUploadId = `orva-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const total = file.size;
    let start = 0;
    let lastData = null;

    while (start < total) {
        const end = Math.min(start + CLOUDINARY_CHUNK_BYTES, total);
        const chunk = file.slice(start, end);
        const formData = buildCloudinaryFormData(chunk, cfg, fileName);
        const chunkHeaders = {
            "X-Unique-Upload-Id": uniqueUploadId,
            "Content-Range": `bytes ${start}-${end - 1}/${total}`,
        };
        const chunkStartRatio = start / total;
        const chunkSpanRatio = (end - start) / total;
        const res = await postWithProgress(cfg.uploadUrl, formData, chunkHeaders, (ratio) => {
            report(5 + (chunkStartRatio + ratio * chunkSpanRatio) * 90);
        });
        if (!res.ok) {
            const msg = res.data?.error?.message || `Chunk upload failed (${res.status}).`;
            const err = new Error(msg);
            err.isSizeLimit = /file size too large|maximum is/i.test(msg);
            throw err;
        }
        lastData = res.data;
        start = end;
    }

    report(100);
    return buildCloudinaryMetaVideoUrl(cfg, lastData);
}

/**
 * Last-resort in-browser optimizer for gigantic raw 4K camera files (> 100MB)
 * when the cloud plan caps raw video input at 100MB.
 */
async function compressOversizedVideoInBrowser(file, onProgress = null) {
    if (typeof window === "undefined" || typeof window.MediaRecorder === "undefined") {
        throw new Error("Video is over 100MB and this browser cannot auto-compress it.");
    }
    const mimeType = window.MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
        ? "video/webm;codecs=vp8,opus"
        : window.MediaRecorder.isTypeSupported("video/webm")
            ? "video/webm"
            : "";
    if (!mimeType) {
        throw new Error("Video is over 100MB. Please trim or record at 1080p.");
    }

    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const video = document.createElement("video");
        video.src = url;
        video.playsInline = true;
        video.muted = false;
        video.crossOrigin = "anonymous";

        video.onloadedmetadata = async () => {
            try {
                const maxSide = 1080;
                const vw = video.videoWidth || 720;
                const vh = video.videoHeight || 1280;
                const scale = Math.min(1, maxSide / Math.max(vw, vh));
                const cw = Math.max(2, Math.round((vw * scale) / 2) * 2);
                const ch = Math.max(2, Math.round((vh * scale) / 2) * 2);

                const canvas = document.createElement("canvas");
                canvas.width = cw;
                canvas.height = ch;
                const ctx = canvas.getContext("2d");

                const canvasStream = canvas.captureStream(24);
                let combinedStream = canvasStream;
                try {
                    const AudioCtx = window.AudioContext || window.webkitAudioContext;
                    if (AudioCtx) {
                        const audioCtx = new AudioCtx();
                        const source = audioCtx.createMediaElementSource(video);
                        const dest = audioCtx.createMediaStreamDestination();
                        source.connect(dest);
                        combinedStream = new MediaStream([
                            ...canvasStream.getVideoTracks(),
                            ...dest.stream.getAudioTracks(),
                        ]);
                    }
                } catch {
                    video.muted = true;
                }

                const chunks = [];
                const recorder = new window.MediaRecorder(combinedStream, {
                    mimeType,
                    videoBitsPerSecond: 2_200_000,
                });
                recorder.ondataavailable = (e) => {
                    if (e.data && e.data.size > 0) chunks.push(e.data);
                };
                recorder.onstop = () => {
                    URL.revokeObjectURL(url);
                    const blob = new Blob(chunks, { type: "video/webm" });
                    const baseName = String(file.name || "orva-video").replace(/\.[^.]+$/, "");
                    resolve(new File([blob], `${baseName}-optimized.webm`, { type: "video/webm" }));
                };
                recorder.onerror = () => {
                    URL.revokeObjectURL(url);
                    reject(new Error("Could not optimize large video in browser."));
                };

                const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 30;
                let rafId = 0;
                const draw = () => {
                    if (video.paused || video.ended) return;
                    ctx.drawImage(video, 0, 0, cw, ch);
                    if (typeof onProgress === "function") {
                        onProgress(Math.min(45, Math.round((video.currentTime / duration) * 45)));
                    }
                    rafId = requestAnimationFrame(draw);
                };

                video.onended = () => {
                    cancelAnimationFrame(rafId);
                    if (recorder.state !== "inactive") recorder.stop();
                };

                recorder.start(500);
                await video.play();
                draw();
            } catch (err) {
                URL.revokeObjectURL(url);
                reject(err);
            }
        };

        video.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error("Could not read this video format for browser optimization."));
        };
    });
}

async function requestSignedMediaConfig(file, { label = "", authToken = "" }) {
    const contentType = inferMime(file);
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
    return { ok: signRes.ok, data: signData, contentType };
}

/**
 * Uploads ANY video format & ANY size directly to Cloudinary (with automatic H.264/AAC MP4
 * transcoding for Instagram & Facebook Reels + chunked uploads + automatic large-file optimization),
 * with automatic fallback to Supabase Storage signed upload.
 */
export async function uploadVideoFileDirect(file, { label = "", token = "", onProgress = null } = {}) {
    if (!file) throw new Error("Choose a video file to upload.");
    const authToken = token || await getAuthToken();
    const { ok: signOk, data: signData, contentType } = await requestSignedMediaConfig(file, { label, authToken });

    // 1. Primary path: Direct signed upload to Cloudinary (ANY format, chunked ANY size, auto Meta H.264/AAC MP4!)
    if (signOk && signData?.cloudinary?.uploadUrl && signData?.cloudinary?.signature) {
        try {
            const url = await uploadToCloudinaryDirect(file, signData.cloudinary, onProgress);
            if (url) return { url, provider: "cloudinary" };
        } catch (cloudErr) {
            // If raw file exceeded 100MB Cloudinary Free tier limit, auto-optimize in browser & upload!
            if (cloudErr?.isSizeLimit) {
                const optimized = await compressOversizedVideoInBrowser(file, onProgress);
                const fresh = await requestSignedMediaConfig(optimized, { label, authToken });
                if (fresh.ok && fresh.data?.cloudinary?.uploadUrl) {
                    const url = await uploadToCloudinaryDirect(
                        optimized,
                        fresh.data.cloudinary,
                        (pct) => {
                            if (typeof onProgress === "function") onProgress(50 + Math.round(pct * 0.5));
                        }
                    );
                    if (url) return { url, provider: "cloudinary" };
                }
            }
            // Otherwise fall through to Supabase Storage fallback below
        }
    }

    // 2. Fallback path: Direct signed upload to Supabase Storage
    const sbSign = signData?.fallback || signData;
    if (signOk && sbSign?.bucket && sbSign?.path && sbSign?.token && sbSign?.publicUrl) {
        const { error: uploadErr } = await supabase.storage
            .from(sbSign.bucket)
            .uploadToSignedUrl(sbSign.path, sbSign.token, file, {
                contentType: sbSign.contentType || contentType,
                upsert: true,
            });

        if (!uploadErr) {
            if (typeof onProgress === "function") onProgress(100);
            return { url: sbSign.publicUrl, provider: "supabase" };
        }

        if (sbSign.signedUrl) {
            const putRes = await fetch(sbSign.signedUrl, {
                method: "PUT",
                headers: {
                    "Content-Type": sbSign.contentType || contentType,
                    "x-upsert": "true",
                },
                body: file,
            });
            if (putRes.ok) {
                if (typeof onProgress === "function") onProgress(100);
                return { url: sbSign.publicUrl, provider: "supabase" };
            }
            const putText = await putRes.text().catch(() => "");
            throw new Error(putText || uploadErr.message || "Could not upload video to storage.");
        }

        throw new Error(uploadErr.message || "Could not upload video to storage.");
    }

    // 3. Last-resort fallback for small videos (<= 3.8MB) through server route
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
            if (typeof onProgress === "function") onProgress(100);
            return { url: fallbackData.url, provider: "server" };
        }
        throw new Error(fallbackData?.error || signData?.error || "Could not upload video file.");
    }

    throw new Error(signData?.error || "Could not upload video file. Please try again.");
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
