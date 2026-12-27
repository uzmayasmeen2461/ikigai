import { NextResponse } from "next/server";
import { createSupabaseServiceRole, getAuthenticatedUser, hasSupabaseServiceRoleKey } from "../../../lib/supabaseServer";
import { normalizeStorefrontProfile, slugifyShopName } from "../../../lib/googleStorefront";

export const runtime = "nodejs";

export async function GET(request) {
    const { user, error: authError } = await getAuthenticatedUser(request);
    if (authError || !user) {
        return NextResponse.json({ error: authError || "Not authenticated." }, { status: 401 });
    }
    if (!hasSupabaseServiceRoleKey()) {
        return NextResponse.json({ error: "Server configuration missing." }, { status: 503 });
    }

    const supabase = createSupabaseServiceRole();
    const [{ data: userRow }, { data: freshAuth }, { data: connections }, { count: productCount }] =
        await Promise.all([
            supabase.from("users").select("id, name, email, role, created_at").eq("id", user.id).maybeSingle(),
            supabase.auth.admin.getUserById(user.id).catch(() => ({ data: { user } })),
            supabase
                .from("social_connections")
                .select("channel, status, external_account_name")
                .eq("user_id", user.id)
                .in("channel", ["instagram", "facebook"]),
            supabase
                .from("products")
                .select("id", { count: "exact", head: true })
                .or(`user_id.eq.${user.id},client_id.eq.${user.id}`),
        ]);

    const profile = normalizeStorefrontProfile(userRow || { id: user.id, email: user.email }, freshAuth?.user || user, connections || []);
    return NextResponse.json({
        storefront: profile,
        productCount: Number(productCount || 0),
    });
}

export async function POST(request) {
    const { user, error: authError } = await getAuthenticatedUser(request);
    if (authError || !user) {
        return NextResponse.json({ error: authError || "Not authenticated." }, { status: 401 });
    }
    if (!hasSupabaseServiceRoleKey()) {
        return NextResponse.json({ error: "Server configuration missing." }, { status: 503 });
    }

    const body = await request.json().catch(() => ({}));
    const supabase = createSupabaseServiceRole();

    const [{ data: userRow }, { data: freshAuth }, { data: connections }] = await Promise.all([
        supabase.from("users").select("id, name, email, role, created_at").eq("id", user.id).maybeSingle(),
        supabase.auth.admin.getUserById(user.id).catch(() => ({ data: { user } })),
        supabase
            .from("social_connections")
            .select("channel, status, external_account_name")
            .eq("user_id", user.id)
            .in("channel", ["instagram", "facebook"]),
    ]);

    const existingMeta = freshAuth?.user?.user_metadata || user?.user_metadata || {};
    const prevStore = existingMeta.google_storefront || {};

    const shopName = String(body.shopName ?? prevStore.shopName ?? userRow?.name ?? "").trim().slice(0, 120);
    const category = String(body.category ?? prevStore.category ?? "Local Retail & Services").trim().slice(0, 80);
    const city = String(body.city ?? prevStore.city ?? "India").trim().slice(0, 80);
    const area = String(body.area ?? prevStore.area ?? "").trim().slice(0, 80);
    const address = String(body.address ?? prevStore.address ?? "").trim().slice(0, 220);
    const tagline = String(body.tagline ?? prevStore.tagline ?? "").trim().slice(0, 220);
    const whatsapp = String(body.whatsapp ?? prevStore.whatsapp ?? "").trim().slice(0, 32);
    const googleMapsUrl = String(body.googleMapsUrl ?? prevStore.googleMapsUrl ?? "").trim().slice(0, 300);
    const enabled = body.enabled !== undefined ? Boolean(body.enabled) : prevStore.enabled !== false;

    const rawSlugInput = String(body.slug ?? "").trim();
    const shortId = String(user.id).slice(0, 6).toLowerCase();
    const slug = rawSlugInput
        ? slugifyShopName(rawSlugInput)
        : slugifyShopName(`${shopName}${city ? `-${city}` : ""}`) || `shop-${shortId}`;

    const googleStorefront = {
        ...prevStore,
        shopName,
        category,
        city,
        area,
        address,
        tagline,
        whatsapp,
        googleMapsUrl,
        slug,
        enabled,
        updatedAt: new Date().toISOString(),
    };

    const { data: updated, error: updateErr } = await supabase.auth.admin.updateUserById(user.id, {
        user_metadata: {
            ...existingMeta,
            business_name: shopName || existingMeta.business_name,
            google_storefront: googleStorefront,
        },
    });

    if (updateErr) {
        return NextResponse.json({ error: updateErr.message || "Could not save Google Storefront settings." }, { status: 500 });
    }

    const profile = normalizeStorefrontProfile(userRow || { id: user.id, email: user.email }, updated?.user || freshAuth?.user, connections || []);
    return NextResponse.json({
        ok: true,
        storefront: profile,
    });
}
