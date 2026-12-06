import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { officialLearningMaterials } from "../../lib/officialLearningMaterials";
import { getUserRole } from "../../lib/onboarding";
import {
    createSupabaseAdmin,
    createSupabaseServiceRole,
    getAuthenticatedUser,
    hasSupabaseServiceRoleKey,
} from "../../lib/supabaseServer";

export const runtime = "nodejs";

const LEARNING_BUCKET = "learning-materials";
const MAX_PDF_BYTES = 25 * 1024 * 1024;

async function ensureLearningBucket(supabase) {
    const { data } = await supabase.storage.getBucket(LEARNING_BUCKET);
    if (data?.id || data?.name) {
        await supabase.storage.updateBucket(LEARNING_BUCKET, {
            public: true,
            fileSizeLimit: MAX_PDF_BYTES,
            allowedMimeTypes: ["application/pdf"],
        });
        return;
    }

    const { error } = await supabase.storage.createBucket(LEARNING_BUCKET, {
        public: true,
        fileSizeLimit: MAX_PDF_BYTES,
        allowedMimeTypes: ["application/pdf"],
    });

    if (error && !String(error.message || "").toLowerCase().includes("already exists")) {
        throw error;
    }
}

export async function GET() {
    const supabase = hasSupabaseServiceRoleKey() ? createSupabaseServiceRole() : createSupabaseAdmin();
    const { data, error } = await supabase
        .from("trainings")
        .select("*")
        .order("created_at", { ascending: false });

    const dbItems = error ? [] : (data || []);
    const existingLinks = new Set(dbItems.map((item) => String(item.link || "").trim()));
    const builtIn = officialLearningMaterials.filter((item) => !existingLinks.has(item.link));

    return NextResponse.json({ trainings: [...builtIn, ...dbItems] });
}

export async function POST(request) {
    const { user, error: authError } = await getAuthenticatedUser(request);
    if (authError || !user) return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    if (!hasSupabaseServiceRoleKey()) {
        return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY is required to upload learning PDFs." }, { status: 503 });
    }

    const supabase = createSupabaseServiceRole();
    const role = await getUserRole(supabase, user.id);
    if (role !== "admin") {
        return NextResponse.json({ error: "Only admins can upload learning materials." }, { status: 403 });
    }

    const contentType = request.headers.get("content-type") || "";
    let title = "";
    let category = "general";
    let description = "";
    let link = "";
    let fileType = "link";

    if (contentType.includes("multipart/form-data")) {
        const formData = await request.formData();
        title = String(formData.get("title") || "").trim();
        category = String(formData.get("category") || "general").trim().toLowerCase() || "general";
        description = String(formData.get("description") || "").trim();
        link = String(formData.get("link") || "").trim();
        const file = formData.get("file");

        if (file && typeof file.arrayBuffer === "function" && file.size > 0) {
            if (file.type && file.type !== "application/pdf" && !String(file.name || "").toLowerCase().endsWith(".pdf")) {
                return NextResponse.json({ error: "Please upload a PDF file (.pdf)." }, { status: 400 });
            }
            if (file.size > MAX_PDF_BYTES) {
                return NextResponse.json({ error: "PDF file must be under 25 MB." }, { status: 400 });
            }

            await ensureLearningBucket(supabase);
            const safeName = String(file.name || title || "guide")
                .toLowerCase()
                .replace(/\.pdf$/i, "")
                .replace(/[^a-z0-9]+/g, "-")
                .replace(/^-|-$/g, "")
                .slice(0, 60) || "guide";
            const storagePath = `guides/${Date.now()}-${randomUUID().slice(0, 8)}-${safeName}.pdf`;
            const buffer = Buffer.from(await file.arrayBuffer());

            const { error: uploadError } = await supabase.storage
                .from(LEARNING_BUCKET)
                .upload(storagePath, buffer, {
                    contentType: "application/pdf",
                    upsert: true,
                });

            if (uploadError) {
                return NextResponse.json({ error: uploadError.message || "Could not upload PDF." }, { status: 500 });
            }

            const { data: publicData } = supabase.storage.from(LEARNING_BUCKET).getPublicUrl(storagePath);
            link = publicData.publicUrl;
            fileType = "pdf";
            if (!title) {
                title = String(file.name || "Learning Guide").replace(/\.pdf$/i, "").replace(/[-_]+/g, " ").trim();
            }
        }
    } else {
        const body = await request.json().catch(() => ({}));
        title = String(body.title || "").trim();
        category = String(body.category || "general").trim().toLowerCase() || "general";
        description = String(body.description || "").trim();
        link = String(body.link || "").trim();
        fileType = link.toLowerCase().includes(".pdf") ? "pdf" : "link";
    }

    if (!title) return NextResponse.json({ error: "Enter a title for the learning material." }, { status: 400 });
    if (!link) return NextResponse.json({ error: "Upload a PDF file or enter a link." }, { status: 400 });

    const fullPayload = { title, category, link, description, file_type: fileType };
    let { data, error } = await supabase.from("trainings").insert(fullPayload).select("*").single();

    if (error && /description|file_type|column|schema cache/i.test(error.message || "")) {
        const fallback = await supabase
            .from("trainings")
            .insert({ title, category, link })
            .select("*")
            .single();
        data = fallback.data;
        error = fallback.error;
    }

    if (error) {
        return NextResponse.json({ error: error.message || "Could not save learning material." }, { status: 500 });
    }

    return NextResponse.json({ message: "Learning material published to Worker Learning Hub.", training: data }, { status: 201 });
}

export async function DELETE(request) {
    const { user, error: authError } = await getAuthenticatedUser(request);
    if (authError || !user) return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    if (!hasSupabaseServiceRoleKey()) {
        return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY is required." }, { status: 503 });
    }

    const supabase = createSupabaseServiceRole();
    const role = await getUserRole(supabase, user.id);
    if (role !== "admin") {
        return NextResponse.json({ error: "Only admins can delete learning materials." }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Material id is required." }, { status: 400 });

    const { error } = await supabase.from("trainings").delete().eq("id", id);
    if (error) return NextResponse.json({ error: error.message || "Could not remove material." }, { status: 500 });

    return NextResponse.json({ message: "Learning material removed." });
}
