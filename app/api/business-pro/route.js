import { NextResponse } from "next/server";
import { getUserRole } from "../../lib/onboarding";
import { createSupabaseServiceRole, getAuthenticatedUser, hasSupabaseServiceRoleKey } from "../../lib/supabaseServer";
import { generateProductCode, normalizeInventoryStatus } from "../../lib/inventory";
import { nowISTISOString } from "../../lib/istDate";

async function authorizeBusinessPro(request) {
    const { user, error: authError } = await getAuthenticatedUser(request);
    if (authError || !user) {
        return { ok: false, status: 401, error: authError || "Not authenticated." };
    }
    if (!hasSupabaseServiceRoleKey()) {
        return { ok: false, status: 503, error: "Server configuration missing." };
    }
    const supabase = createSupabaseServiceRole();
    const role = await getUserRole(supabase, user.id);

    if (role !== "admin") {
        const { data: fresh } = await supabase.auth.admin.getUserById(user.id).catch(() => ({ data: { user: null } }));
        const appMeta = fresh?.user?.app_metadata || user?.app_metadata || {};
        if (!appMeta.business_pro_enabled) {
            return { ok: false, status: 403, error: "Business Pro Studio requires admin activation." };
        }
    }

    return { ok: true, user, role, supabase };
}

/**
 * GET /api/business-pro
 * Loads the logged-in user's shared ORVA products (so Reel/Carousel/Story studios stay in sync)
 * plus any persisted Business Pro profile/documents/jobs if the SQL tables are installed.
 */
export async function GET(request) {
    const auth = await authorizeBusinessPro(request);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { user, supabase } = auth;

    const { data: products, error: prodErr } = await supabase
        .from("products")
        .select("*")
        .or(`user_id.eq.${user.id},client_id.eq.${user.id}`)
        .order("created_at", { ascending: false })
        .limit(300);

    if (prodErr) {
        return NextResponse.json({ error: prodErr.message || "Could not load catalog." }, { status: 500 });
    }

    // Best-effort load of Business Pro cloud tables (graceful if SQL migration not run yet)
    const [profileRes, docsRes, jobsRes, custRes] = await Promise.all([
        supabase.from("business_pro_profiles").select("*").eq("user_id", user.id).maybeSingle().then((r) => r, () => ({ data: null })),
        supabase.from("business_pro_documents").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(100).then((r) => r, () => ({ data: null })),
        supabase.from("business_pro_jobs").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(100).then((r) => r, () => ({ data: null })),
        supabase.from("business_pro_customers").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(200).then((r) => r, () => ({ data: null })),
    ]);

    return NextResponse.json({
        userId: user.id,
        sharedProducts: products || [],
        cloudTablesReady: !profileRes?.error && !docsRes?.error,
        profile: profileRes?.data || null,
        documents: docsRes?.data || null,
        jobs: jobsRes?.data || null,
        customers: custRes?.data || null,
    });
}

/**
 * POST /api/business-pro
 * Syncs newly added / imported Business Pro items straight into ORVA's shared `products` table
 * so they immediately appear inside Reel Studio, Carousel Studio, Story Studio & AI Inventory!
 */
export async function POST(request) {
    const auth = await authorizeBusinessPro(request);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { user, supabase } = auth;

    const body = await request.json().catch(() => ({}));
    const action = String(body.action || "sync_products");

    if (action === "sync_products") {
        const items = Array.isArray(body.items) ? body.items.slice(0, 200) : [];
        if (!items.length) return NextResponse.json({ synced: [] });

        const rowsToInsert = items.map((item, idx) => {
            const name = String(item.name || "Item").trim().slice(0, 140);
            const sku = String(item.productId || generateProductCode(name, idx + 1)).trim().slice(0, 40);
            const sellingPrice = Math.max(0, Math.round(Number(item.customerPriceInclGst || item.sellingPrice || item.costPrice || 0)));
            const stock = Math.max(0, Math.round(Number(item.stock ?? 10)));
            const img = typeof item.imageUrl === "string" && item.imageUrl.length > 0 && !item.imageUrl.startsWith("data:image/svg+xml")
                ? item.imageUrl
                : null;
            return {
                user_id: user.id,
                client_id: user.id,
                product_name: name,
                name,
                product_code: sku,
                category: String(item.category || "General").trim(),
                price: sellingPrice,
                stock,
                status: normalizeInventoryStatus(stock),
                notes: String(item.notes || "").trim(),
                image_url: img,
                updated_at: nowISTISOString(),
            };
        });

        const { data: inserted, error } = await supabase
            .from("products")
            .insert(rowsToInsert)
            .select("id, product_name, name, product_code, price, stock, image_url, category");

        if (error) {
            return NextResponse.json({ error: error.message || "Could not sync items to ORVA catalog." }, { status: 500 });
        }
        return NextResponse.json({ synced: inserted || [] }, { status: 201 });
    }

    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
