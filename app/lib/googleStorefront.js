import { createSupabaseServiceRole, hasSupabaseServiceRoleKey } from "./supabaseServer";
import { productName, productStock } from "./inventory";

export const SITE_BASE_URL = (process.env.NEXT_PUBLIC_APP_URL || "https://www.orva.digital").replace(/\/+$/, "");

export function slugifyShopName(input = "") {
    return String(input || "")
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 64);
}

export function cleanPhoneDigits(phone = "") {
    const digits = String(phone || "").replace(/\D/g, "");
    if (!digits) return "";
    if (digits.length === 10) return `91${digits}`;
    return digits;
}

export function buildDefaultSlug(userRow, authUser) {
    const meta = authUser?.user_metadata?.google_storefront || {};
    if (meta.slug && slugifyShopName(meta.slug)) {
        return slugifyShopName(meta.slug);
    }
    const baseName =
        meta.shopName ||
        authUser?.user_metadata?.business_name ||
        userRow?.name ||
        (userRow?.email ? String(userRow.email).split("@")[0] : "");
    const cityPart = meta.city ? `-${meta.city}` : "";
    const shortId = String(userRow?.id || authUser?.id || "").slice(0, 6).toLowerCase();
    const candidate = slugifyShopName(`${baseName}${cityPart}`);
    if (candidate) return `${candidate}-${shortId}`;
    return `shop-${shortId || "orva"}`;
}

export function normalizeStorefrontProfile(userRow, authUser, connections = []) {
    const meta = authUser?.user_metadata?.google_storefront || {};
    const igConn = (connections || []).find((c) => c.channel === "instagram" && c.status === "connected");
    const fbConn = (connections || []).find((c) => c.channel === "facebook" && c.status === "connected");

    const shopName =
        String(meta.shopName || "").trim() ||
        String(authUser?.user_metadata?.business_name || "").trim() ||
        String(igConn?.external_account_name || fbConn?.external_account_name || "").trim() ||
        String(userRow?.name || "").trim() ||
        "ORVA Partner Store";

    const slug = buildDefaultSlug(userRow, authUser);

    return {
        userId: userRow?.id || authUser?.id || "",
        slug,
        url: `${SITE_BASE_URL}/shop/${slug}`,
        shopName,
        category: String(meta.category || "Local Retail & Services").trim(),
        city: String(meta.city || "India").trim(),
        area: String(meta.area || "").trim(),
        address: String(meta.address || "").trim(),
        tagline:
            String(meta.tagline || "").trim() ||
            `Explore verified products, offers & direct WhatsApp ordering from ${shopName}.`,
        whatsapp: String(meta.whatsapp || "").trim(),
        whatsappDigits: cleanPhoneDigits(meta.whatsapp || ""),
        googleMapsUrl: String(meta.googleMapsUrl || "").trim(),
        instagramHandle: String(meta.instagramHandle || igConn?.external_account_name || "").trim(),
        facebookPage: String(meta.facebookPage || fbConn?.external_account_name || "").trim(),
        enabled: meta.enabled !== false,
        updatedAt: meta.updatedAt || userRow?.created_at || new Date().toISOString(),
    };
}

/**
 * Lists all public client storefronts that either have active products or configured storefront details.
 * Runs cleanly with zero DB schema changes using existing Supabase Auth + users + products tables.
 */
export async function listPublicStorefronts() {
    if (!hasSupabaseServiceRoleKey()) return [];
    const supabase = createSupabaseServiceRole();

    const [{ data: usersRows }, { data: authList }, { data: productsRows }, { data: connectionsRows }] =
        await Promise.all([
            supabase.from("users").select("id, name, email, role, created_at").limit(500),
            supabase.auth.admin.listUsers({ page: 1, perPage: 500 }).catch(() => ({ data: { users: [] } })),
            supabase
                .from("products")
                .select("id, user_id, client_id, updated_at, created_at")
                .order("created_at", { ascending: false })
                .limit(2000),
            supabase
                .from("social_connections")
                .select("user_id, channel, status, external_account_name")
                .in("channel", ["instagram", "facebook"])
                .eq("status", "connected"),
        ]);

    const authById = new Map();
    for (const u of authList?.users || []) {
        authById.set(String(u.id), u);
    }

    const userById = new Map();
    for (const u of usersRows || []) {
        userById.set(String(u.id), u);
    }

    const prodCountByUser = new Map();
    const latestProdAtByUser = new Map();
    for (const p of productsRows || []) {
        const ownerId = String(p.client_id || p.user_id || "");
        if (!ownerId) continue;
        prodCountByUser.set(ownerId, (prodCountByUser.get(ownerId) || 0) + 1);
        const ts = p.updated_at || p.created_at;
        if (ts && !latestProdAtByUser.has(ownerId)) {
            latestProdAtByUser.set(ownerId, ts);
        }
    }

    const connByUser = new Map();
    for (const c of connectionsRows || []) {
        const uid = String(c.user_id || "");
        if (!uid) continue;
        const arr = connByUser.get(uid) || [];
        arr.push(c);
        connByUser.set(uid, arr);
    }

    const allIds = new Set([...userById.keys(), ...authById.keys()]);
    const storefronts = [];

    for (const uid of allIds) {
        const userRow = userById.get(uid) || { id: uid };
        const authUser = authById.get(uid) || null;
        const role = String(userRow.role || "client").toLowerCase();
        if (role === "worker" || role === "partner") continue;

        const productCount = prodCountByUser.get(uid) || 0;
        const hasConfiguredStore = Boolean(authUser?.user_metadata?.google_storefront?.shopName);
        if (productCount === 0 && !hasConfiguredStore) continue;

        const profile = normalizeStorefrontProfile(userRow, authUser, connByUser.get(uid) || []);
        if (!profile.enabled) continue;

        storefronts.push({
            ...profile,
            productCount,
            lastModified: latestProdAtByUser.get(uid) || profile.updatedAt,
        });
    }

    return storefronts;
}

export async function getPublicStorefrontBySlug(rawSlug) {
    const targetSlug = slugifyShopName(rawSlug);
    if (!targetSlug || !hasSupabaseServiceRoleKey()) return null;

    const storefronts = await listPublicStorefronts();
    const match = storefronts.find(
        (s) => s.slug === targetSlug || String(s.userId).toLowerCase() === targetSlug
    );
    if (!match) return null;

    const supabase = createSupabaseServiceRole();
    const { data: products } = await supabase
        .from("products")
        .select("*")
        .or(`user_id.eq.${match.userId},client_id.eq.${match.userId}`)
        .order("created_at", { ascending: false })
        .limit(120);

    const normalizedProducts = (products || []).map((row) => ({
        id: row.id,
        name: productName(row),
        price: Number(row.price || 0),
        stock: productStock(row),
        status: row.status || "in_stock",
        category: row.category || match.category,
        description: row.description || row.notes || "",
        imageUrl: row.cleaned_image_url || row.image_url || "",
        sku: row.sku || row.product_code || "",
        url: `${SITE_BASE_URL}/catalog-item/${row.id}`,
    }));

    return {
        store: match,
        products: normalizedProducts,
    };
}
