import { NextResponse } from "next/server";
import { maxProductVideoBytes, uploadProductVideoBuffer } from "../../../lib/productImageStorage";
import { getAuthenticatedUser, hasSupabaseServiceRoleKey } from "../../../lib/supabaseServer";

export const runtime = "nodejs";

const VIDEO_EXT_RE = /\.(mp4|mov|webm|m4v|mkv|avi|3gp|3g2|mpeg|mpg|ogv|ogg|wmv|flv|ts|mts|m2ts|vob|hevc|h264|h265)$/i;

function inferVideoContentType(file) {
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
    if (VIDEO_EXT_RE.test(name)) return "video/mp4";
    return raw;
}

export async function POST(request) {
    const { user, error } = await getAuthenticatedUser(request);
    if (error || !user) return NextResponse.json({ error: "Please sign in to upload reel videos." }, { status: 401 });
    if (!hasSupabaseServiceRoleKey()) {
        return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY is required to upload reel videos." }, { status: 500 });
    }

    let formData;
    try {
        formData = await request.formData();
    } catch {
        return NextResponse.json({ error: "Upload a valid reel video file." }, { status: 400 });
    }

    const file = formData.get("file");
    if (!file || typeof file.arrayBuffer !== "function") {
        return NextResponse.json({ error: "Choose a video file to upload." }, { status: 400 });
    }

    const contentType = inferVideoContentType(file);
    if (!contentType.startsWith("video/") && !VIDEO_EXT_RE.test(String(file.name || ""))) {
        return NextResponse.json({ error: "Please choose a valid video file." }, { status: 400 });
    }
    if (file.size > maxProductVideoBytes) {
        return NextResponse.json({ error: "Video file is too large for server upload." }, { status: 400 });
    }

    try {
        const buffer = Buffer.from(await file.arrayBuffer());
        const url = await uploadProductVideoBuffer(buffer, {
            contentType,
            userId: user.id,
            productId: `standalone-reel-${Date.now()}`,
            label: formData.get("label") || file.name || "orva-reel",
        });
        return NextResponse.json({ url });
    } catch (uploadError) {
        return NextResponse.json({ error: uploadError.message || "Could not upload reel video." }, { status: 500 });
    }
}
