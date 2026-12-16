import { NextResponse } from "next/server";
import { getUserRole } from "../../lib/onboarding";
import { createSupabaseServiceRole, getAuthenticatedUser, hasSupabaseServiceRoleKey } from "../../lib/supabaseServer";
import { generateProductCode, normalizeInventoryStatus } from "../../lib/inventory";
import { isInlineImageUrl, uploadProductImageIfNeeded } from "../../lib/productImageStorage";
import { nowISTISOString } from "../../lib/istDate";

export const runtime = "nodejs";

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
 * Loads the logged-in user's universal ORVA products (100% shared with Products, Reel, Carousel & Story Studios)
 * plus their connected Instagram & Facebook Page status.
 */
export async function GET(request) {
    const auth = await authorizeBusinessPro(request);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { user, supabase } = auth;

    const [{ data: products, error: prodErr }, { data: connections }, { data: contentOutputs }] = await Promise.all([
        supabase
            .from("products")
            .select("*")
            .or(`user_id.eq.${user.id},client_id.eq.${user.id}`)
            .order("created_at", { ascending: false })
            .limit(500),
        supabase
            .from("social_connections")
            .select("channel, status, external_account_name")
            .eq("user_id", user.id)
            .in("channel", ["instagram", "facebook"]),
        supabase
            .from("product_content_outputs")
            .select("product_id, instagram_caption, instagram_hashtags, facebook_description, whatsapp_description, updated_at")
            .eq("client_id", user.id)
            .is("task_id", null)
            .order("updated_at", { ascending: false })
            .limit(500),
    ]);

    if (prodErr) {
        return NextResponse.json({ error: prodErr.message || "Could not load catalog." }, { status: 500 });
    }

    const captionByProductId = new Map();
    for (const out of contentOutputs || []) {
        const pid = String(out.product_id || "");
        if (!pid || captionByProductId.has(pid)) continue;
        const ig = [out.instagram_caption, out.instagram_hashtags]
            .filter(Boolean)
            .join("\n\n")
            .trim();
        captionByProductId.set(pid, ig || out.facebook_description || "");
    }

    const enrichedProducts = (products || []).map((row) => ({
        ...row,
        saved_caption: captionByProductId.get(String(row.id)) || "",
    }));

    const connSummary = {
        instagram: false,
        instagramName: "",
        facebook: false,
        facebookName: "",
    };
    for (const row of connections || []) {
        if (row.channel === "instagram" && row.status === "connected") {
            connSummary.instagram = true;
            connSummary.instagramName = row.external_account_name || "";
        }
        if (row.channel === "facebook" && row.status === "connected") {
            connSummary.facebook = true;
            connSummary.facebookName = row.external_account_name || "";
        }
    }

    return NextResponse.json({
        userId: user.id,
        sharedProducts: enrichedProducts,
        connections: connSummary,
    });
}

/**
 * POST /api/business-pro
 * Inserts newly added or Tally/Excel-imported items directly into ORVA's universal `products` table
 * so they appear immediately in Products, Reel Studio, Carousel Studio, Story Studio & Business Pro!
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

        const rowsToInsert = [];
        for (let idx = 0; idx < items.length; idx += 1) {
            const item = items[idx];
            const name = String(item.name || "Item").trim().slice(0, 140);
            const sku = String(item.productId || generateProductCode(name, idx + 1)).trim().toUpperCase().slice(0, 40);
            const sellingPrice = Math.max(0, Math.round(Number(item.customerPriceInclGst || item.sellingPrice || item.costPrice || 0)));
            const stock = Math.max(0, Math.round(Number(item.stock ?? 10)));

            let publicImg = null;
            const rawImg = String(item.imageUrl || "").trim();
            if (rawImg && !rawImg.startsWith("data:image/svg+xml")) {
                if (isInlineImageUrl(rawImg)) {
                    try {
                        publicImg = await uploadProductImageIfNeeded(rawImg, {
                            userId: user.id,
                            productId: `bp-${Date.now()}-${idx}`,
                            label: "product",
                        });
                    } catch {
                        publicImg = null;
                    }
                } else if (/^https?:\/\//i.test(rawImg)) {
                    publicImg = rawImg;
                }
            }

            rowsToInsert.push({
                user_id: user.id,
                client_id: user.id,
                product_name: name,
                name,
                sku,
                product_code: sku,
                category: String(item.category || "General").trim(),
                price: sellingPrice,
                stock,
                status: normalizeInventoryStatus(stock),
                notes: String(item.notes || "").trim(),
                description: String(item.notes || "").trim(),
                image_url: publicImg,
                cleaned_image_url: publicImg,
                updated_at: nowISTISOString(),
            });
        }

        const { data: inserted, error } = await supabase
            .from("products")
            .insert(rowsToInsert)
            .select("*");

        if (error) {
            return NextResponse.json({ error: error.message || "Could not save items to ORVA catalog." }, { status: 500 });
        }
        return NextResponse.json({ synced: inserted || [] }, { status: 201 });
    }

    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}

/**
 * PATCH /api/business-pro
 * Updates a universal ORVA product (photo, price after margin/GST change, stock, name, category)
 * so changes in Business Pro reflect immediately in Products, Reel Studio, Carousel Studio & Story Studio!
 */
export async function PATCH(request) {
    const auth = await authorizeBusinessPro(request);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { user, supabase } = auth;

    const body = await request.json().catch(() => ({}));
    const orvaProductId = String(body.orvaProductId || body.productId || "").trim();
    if (!orvaProductId) {
        return NextResponse.json({ error: "orvaProductId is required." }, { status: 400 });
    }

    const { data: existing } = await supabase
        .from("products")
        .select("*")
        .eq("id", orvaProductId)
        .maybeSingle();

    if (!existing || (existing.user_id !== user.id && existing.client_id !== user.id)) {
        return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }

    const patch = { updated_at: nowISTISOString() };
    if (body.name !== undefined) {
        const cleanName = String(body.name || "").trim().slice(0, 140);
        if (cleanName) {
            patch.name = cleanName;
            patch.product_name = cleanName;
        }
    }
    if (body.category !== undefined) {
        patch.category = String(body.category || "General").trim();
    }
    if (body.price !== undefined) {
        patch.price = Math.max(0, Math.round(Number(body.price || 0)));
    }
    if (body.stock !== undefined) {
        const stock = Math.max(0, Math.round(Number(body.stock || 0)));
        patch.stock = stock;
        patch.status = normalizeInventoryStatus(stock);
    }
    if (body.notes !== undefined) {
        const cleanNotes = String(body.notes || "").trim();
        patch.notes = cleanNotes;
        patch.description = cleanNotes;
    }
    if (body.imageUrl !== undefined) {
        const rawImg = String(body.imageUrl || "").trim();
        if (rawImg && !rawImg.startsWith("data:image/svg+xml")) {
            let finalUrl = rawImg;
            if (isInlineImageUrl(rawImg)) {
                finalUrl = await uploadProductImageIfNeeded(rawImg, {
                    userId: user.id,
                    productId: existing.id,
                    label: "product",
                });
            }
            patch.image_url = finalUrl;
            patch.cleaned_image_url = finalUrl;
        }
    }

    const { data: updated, error } = await supabase
        .from("products")
        .update(patch)
        .eq("id", existing.id)
        .select("*")
        .single();

    if (error) {
        return NextResponse.json({ error: error.message || "Could not update product." }, { status: 500 });
    }

    return NextResponse.json({ product: updated });
}

/**
 * DELETE /api/business-pro?id=<orvaProductId>
 * Removes a product from the universal ORVA catalog.
 */
export async function DELETE(request) {
    const auth = await authorizeBusinessPro(request);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { user, supabase } = auth;

    const { searchParams } = new URL(request.url);
    const id = String(searchParams.get("id") || "").trim();
    if (!id) return NextResponse.json({ error: "Product id is required." }, { status: 400 });

    const { data: existing } = await supabase
        .from("products")
        .select("id, user_id, client_id")
        .eq("id", id)
        .maybeSingle();

    if (!existing || (existing.user_id !== user.id && existing.client_id !== user.id)) {
        return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }

    const { error } = await supabase.from("products").delete().eq("id", id);
    if (error) return NextResponse.json({ error: error.message || "Could not delete product." }, { status: 500 });
    return NextResponse.json({ ok: true, id });
}
