import { NextResponse } from "next/server";
import { createSignedImageUpload, createSignedVideoUpload } from "../../../../lib/productImageStorage";
import { getAuthenticatedUser, hasSupabaseServiceRoleKey } from "../../../../lib/supabaseServer";
import { createSignedCloudinaryVideoUpload, hasCloudinaryUploadConfig } from "../../../../lib/uploadToCloudinary";

export const runtime = "nodejs";

const allowedImageTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"];

function inferVideoContentType(fileType = "", fileName = "") {
    const raw = String(fileType || "").toLowerCase().trim();
    if (raw.startsWith("video/")) return raw === "video/x-m4v" ? "video/mp4" : raw;
    const name = String(fileName || "").toLowerCase();
    if (name.endsWith(".mov")) return "video/quicktime";
    if (name.endsWith(".webm")) return "video/webm";
    if (name.endsWith(".mkv")) return "video/x-matroska";
    if (name.endsWith(".avi")) return "video/x-msvideo";
    if (name.endsWith(".3gp")) return "video/3gpp";
    if (name.endsWith(".3g2")) return "video/3gpp2";
    if (name.endsWith(".ogv") || name.endsWith(".ogg")) return "video/ogg";
    if (name.endsWith(".mpeg") || name.endsWith(".mpg")) return "video/mpeg";
    if (name.endsWith(".wmv")) return "video/x-ms-wmv";
    if (name.endsWith(".flv")) return "video/x-flv";
    if (name.endsWith(".ts") || name.endsWith(".mts") || name.endsWith(".m2ts")) return "video/mp2t";
    return "video/mp4";
}

function inferImageContentType(fileType = "", fileName = "") {
    const raw = String(fileType || "").toLowerCase().trim();
    if (allowedImageTypes.includes(raw)) return raw === "image/jpg" ? "image/jpeg" : raw;
    const name = String(fileName || "").toLowerCase();
    if (name.endsWith(".png")) return "image/png";
    if (name.endsWith(".webp")) return "image/webp";
    if (name.endsWith(".gif")) return "image/gif";
    return "image/jpeg";
}

export async function POST(request) {
    const { user, error } = await getAuthenticatedUser(request);
    if (error || !user) return NextResponse.json({ error: "Please sign in to upload media." }, { status: 401 });

    const body = await request.json().catch(() => ({}));
    const mediaKind = String(body.mediaKind || "video").toLowerCase();
    const fileName = String(body.fileName || (mediaKind === "image" ? "orva-image.jpg" : "orva-video.mp4"));
    const fileSize = Number(body.fileSize || 0);
    const label = String(body.label || fileName || "orva-media");

    if (mediaKind === "image") {
        if (!hasSupabaseServiceRoleKey()) {
            return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY is required to upload images." }, { status: 500 });
        }
        if (fileSize > 15 * 1024 * 1024) {
            return NextResponse.json({ error: "Image must be under 15MB." }, { status: 400 });
        }
        try {
            const signed = await createSignedImageUpload({
                contentType: inferImageContentType(body.contentType, fileName),
                userId: user.id,
                productId: `marketing-image-${Date.now()}`,
                label,
            });
            return NextResponse.json(signed);
        } catch (signError) {
            return NextResponse.json(
                { error: signError?.message || "Could not prepare image upload." },
                { status: 500 }
            );
        }
    }

    // Video upload: prefer Cloudinary (supports ANY format, chunked large sizes, and auto H.264/AAC MP4 transcoding for Instagram & Facebook!)
    const contentType = inferVideoContentType(body.contentType, fileName);
    let cloudinaryPayload = null;
    if (hasCloudinaryUploadConfig()) {
        try {
            cloudinaryPayload = createSignedCloudinaryVideoUpload({
                userId: user.id,
                label,
            });
        } catch {
            cloudinaryPayload = null;
        }
    }

    let supabasePayload = null;
    if (hasSupabaseServiceRoleKey()) {
        try {
            supabasePayload = await createSignedVideoUpload({
                contentType,
                userId: user.id,
                productId: `marketing-video-${Date.now()}`,
                label,
            });
        } catch {
            supabasePayload = null;
        }
    }

    if (!cloudinaryPayload && !supabasePayload) {
        return NextResponse.json(
            { error: "Video storage is not configured. Configure Cloudinary or SUPABASE_SERVICE_ROLE_KEY." },
            { status: 500 }
        );
    }

    return NextResponse.json({
        provider: cloudinaryPayload ? "cloudinary" : "supabase",
        cloudinary: cloudinaryPayload,
        fallback: supabasePayload,
        ...(supabasePayload || {}),
    });
}
