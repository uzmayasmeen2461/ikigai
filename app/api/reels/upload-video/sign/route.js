import { NextResponse } from "next/server";
import { createSignedImageUpload, createSignedVideoUpload, maxProductVideoBytes } from "../../../../lib/productImageStorage";
import { getAuthenticatedUser, hasSupabaseServiceRoleKey } from "../../../../lib/supabaseServer";

export const runtime = "nodejs";

const allowedVideoTypes = ["video/mp4", "video/quicktime", "video/webm", "video/x-m4v", "video/mpeg"];
const allowedImageTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"];

function inferVideoContentType(fileType = "", fileName = "") {
    const raw = String(fileType || "").toLowerCase().trim();
    if (allowedVideoTypes.includes(raw)) return raw === "video/x-m4v" ? "video/mp4" : raw;
    const name = String(fileName || "").toLowerCase();
    if (name.endsWith(".mp4") || name.endsWith(".m4v")) return "video/mp4";
    if (name.endsWith(".mov")) return "video/quicktime";
    if (name.endsWith(".webm")) return "video/webm";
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
    if (!hasSupabaseServiceRoleKey()) {
        return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY is required to upload media." }, { status: 500 });
    }

    const body = await request.json().catch(() => ({}));
    const mediaKind = String(body.mediaKind || "video").toLowerCase();
    const fileName = String(body.fileName || (mediaKind === "image" ? "orva-image.jpg" : "orva-video.mp4"));
    const fileSize = Number(body.fileSize || 0);
    const label = String(body.label || fileName || "orva-media");

    if (mediaKind === "image") {
        if (fileSize > 10 * 1024 * 1024) {
            return NextResponse.json({ error: "Image must be under 10MB." }, { status: 400 });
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

    const contentType = inferVideoContentType(body.contentType, fileName);

    if (fileSize > maxProductVideoBytes) {
        return NextResponse.json({ error: "Video must be under 200MB." }, { status: 400 });
    }

    try {
        const signed = await createSignedVideoUpload({
            contentType,
            userId: user.id,
            productId: `marketing-video-${Date.now()}`,
            label,
        });
        return NextResponse.json(signed);
    } catch (signError) {
        return NextResponse.json(
            { error: signError?.message || "Could not prepare video upload." },
            { status: 500 }
        );
    }
}
