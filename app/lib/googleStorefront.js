import { createSupabaseServiceRole, hasSupabaseServiceRoleKey } from "./supabaseServer";
import { productName, productStock } from "./inventory";

export const SITE_BASE_URL = (process.env.NEXT_PUBLIC_APP_URL || "https://www.orva.digital").replace(/\/+$/, "");

export const RESERVED_SHOP_SLUGS = new Set([
    "admin",
    "api",
    "app",
    "auth",
    "billing",
    "business",
    "business-pro",
    "catalog",
    "client",
    "contact",
    "dashboard",
    "demo",
    "download",
    "help",
    "home",
    "login",
    "official",
    "orva",
    "partner",
    "partners",
    "payment",
    "preview",
    "pricing",
    "privacy",
    "privacy-policy",
    "products",
    "robots",
    "services",
    "settings",
    "shop",
    "shops",
    "signup",
    "sitemap",
    "store",
    "support",
    "terms",
    "training",
    "worker",
    "workers",
    "www",
]);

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
    const cityPart = meta.city && meta.city.toLowerCase() !== "india" ? `-${meta.city}` : "";
    const candidate = slugifyShopName(`${baseName}${cityPart}`);
    if (candidate && !RESERVED_SHOP_SLUGS.has(candidate)) return candidate;
    const shortId = String(userRow?.id || authUser?.id || "").slice(0, 6).toLowerCase();
    return candidate ? `${candidate}-${shortId}` : `shop-${shortId || "orva"}`;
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
    const whatsapp = String(meta.whatsapp || "").trim();
    const phone = String(meta.phone || meta.whatsapp || "").trim();

    return {
        userId: userRow?.id || authUser?.id || "",
        slug,
        hasCustomSlug: Boolean(meta.slug),
        url: `${SITE_BASE_URL}/shop/${slug}`,
        shopName,
        contactName: String(meta.contactName || userRow?.name || "").trim(),
        category: String(meta.category || "Local Retail & Services").trim(),
        city: String(meta.city || "India").trim(),
        area: String(meta.area || "").trim(),
        address: String(meta.address || "").trim(),
        tagline:
            String(meta.tagline || "").trim() ||
            `Explore verified products, offers & direct WhatsApp ordering from ${shopName}.`,
        phone,
        phoneDigits: cleanPhoneDigits(phone),
        whatsapp,
        whatsappDigits: cleanPhoneDigits(whatsapp),
        googleMapsUrl: String(meta.googleMapsUrl || "").trim(),
        instagramHandle: String(meta.instagramHandle || igConn?.external_account_name || "").trim(),
        facebookPage: String(meta.facebookPage || fbConn?.external_account_name || "").trim(),
        enabled: meta.enabled !== false,
        updatedAt: meta.updatedAt || userRow?.created_at || new Date().toISOString(),
    };
}

/**
 * Checks whether a desired shop slug is valid and available across all ORVA accounts.
 */
export async function checkShopSlugAvailability(rawSlug, currentUserId = "", cityHint = "") {
    const normalized = slugifyShopName(rawSlug);
    if (!normalized || normalized.length < 3) {
        return {
            available: false,
            slug: normalized,
            reason: "Shop link must be at least 3 letters or numbers (e.g. royal-garments).",
            suggestions: [],
        };
    }

    const citySlug = slugifyShopName(cityHint && cityHint.toLowerCase() !== "india" ? cityHint : "");

    if (RESERVED_SHOP_SLUGS.has(normalized)) {
        const suggestions = [
            citySlug ? `${normalized}-${citySlug}` : `${normalized}-store`,
            `${normalized}-shop`,
            `${normalized}-official`,
        ].filter((s) => !RESERVED_SHOP_SLUGS.has(s));
        return {
            available: false,
            slug: normalized,
            reason: `"${normalized}" is a reserved ORVA system name. Please add your shop or city name.`,
            suggestions,
        };
    }

    const allStores = await listPublicStorefronts({ includeDisabled: true });
    const takenSlugs = new Set();
    let conflictingOwner = null;

    for (const s of allStores) {
        if (String(s.userId) === String(currentUserId)) continue;
        takenSlugs.add(s.slug);
        if (s.slug === normalized) {
            conflictingOwner = s;
        }
    }

    if (!conflictingOwner) {
        return {
            available: true,
            slug: normalized,
            reason: "Available on www.orva.digital!",
            suggestions: [],
        };
    }

    const candidateList = [
        citySlug ? `${normalized}-${citySlug}` : "",
        `${normalized}-store`,
        `${normalized}-shop`,
        `${normalized}-official`,
        `${normalized}-india`,
        `${normalized}-2`,
    ].filter((c) => c && !RESERVED_SHOP_SLUGS.has(c) && !takenSlugs.has(c));

    return {
        available: false,
        slug: normalized,
        reason: `"/shop/${normalized}" is already taken by another business on ORVA.`,
        suggestions: candidateList.slice(0, 3),
    };
}

/**
 * Lists all public client storefronts that either have active products or configured storefront details.
 */
export async function listPublicStorefronts(options = {}) {
    const { includeDisabled = false } = options;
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
        const hasConfiguredStore = Boolean(
            authUser?.user_metadata?.google_storefront?.shopName ||
            authUser?.user_metadata?.google_storefront?.slug
        );
        if (productCount === 0 && !hasConfiguredStore && !includeDisabled) continue;

        const profile = normalizeStorefrontProfile(userRow, authUser, connByUser.get(uid) || []);
        if (!profile.enabled && !includeDisabled) continue;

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
