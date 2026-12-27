import { formatINR } from "./pricing.js";

const GENERIC_TITLES = new Set([
    "",
    "product",
    "orva reel",
    "orva post",
    "marketing content",
    "marketing post",
    "untitled",
    "new arrival",
    "general",
]);

const STOPWORDS = new Set([
    "the", "and", "for", "with", "your", "our", "this", "that", "from", "into",
    "are", "was", "were", "will", "can", "you", "now", "new", "best", "get",
    "buy", "shop", "order", "today", "here", "more", "out", "all", "just",
    "only", "available", "ready", "price", "stock", "status", "message", "dm",
    "whatsapp", "call", "visit", "store", "page", "post", "video", "reel",
    "reels", "instagram", "facebook", "social", "media", "marketing", "content",
    "orva", "general", "item", "product", "products", "aap", "aapke", "aapki",
    "hai", "hain", "mein", "aur", "liye", "kar", "karein", "kijiye", "bhi",
    "nahi", "sirf", "bahut", "sabse", "saath", "apne", "apna", "apni", "ab",
    "toh", "par", "se", "ko", "ki", "ka", "ke", "ya", "pe", "hum", "aaj",
]);

const CTA_PATTERNS = [
    /\bdm\b/i,
    /\bmessage\b/i,
    /\bwhatsapp\b/i,
    /\border\b/i,
    /\bshop\b/i,
    /\bbuy\b/i,
    /\bcall\b/i,
    /\bvisit\b/i,
    /\benquir/i,
    /\binquir/i,
    /\bbook\b/i,
    /\blink\s+in\s+bio\b/i,
    /\bcomment\b/i,
    /\bsave\s+this\b/i,
    /\bcontact\b/i,
    /\btry\b/i,
    /https?:\/\//i,
    /www\.[a-z0-9-]+/i,
    /\b[a-z0-9-]+\.(com|in|digital|co|shop|store)\b/i,
    /\+91[\s-]?\d{5}/,
    /ऑर्डर|मैसेज|व्हाट्सएप|कॉल|जुड़िए|खरीदें|संपर्क/,
];

function cleanLine(value = "") {
    return String(value || "").replace(/\s+/g, " ").trim();
}

function isGenericTitle(value = "") {
    const normalized = cleanLine(value).toLowerCase();
    if (GENERIC_TITLES.has(normalized)) return true;
    if (/^marketing\s+post\s+\d+$/i.test(normalized)) return true;
    return false;
}

function toHashtag(phrase = "") {
    const cleaned = String(phrase || "")
        .replace(/^#+/, "")
        .replace(/[^a-zA-Z0-9\s]/g, " ")
        .trim();
    if (!cleaned) return "";
    const parts = cleaned
        .split(/\s+/)
        .filter((w) => w.length >= 2)
        .slice(0, 3);
    if (!parts.length) return "";
    const camel = parts
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join("");
    if (camel.length < 3 || camel.length > 32) return "";
    return `#${camel}`;
}

export function extractExistingHashtags(text = "") {
    const matches = String(text || "").match(/#[\p{L}\p{N}_]+/gu) || [];
    return matches.map((tag) => tag.trim());
}

export function extractSeoKeywords({ product = {}, caption = "", title = "", businessName = "" } = {}) {
    const keywords = [];
    const seen = new Set();

    const addPhrase = (raw = "") => {
        const clean = cleanLine(raw);
        if (!clean || isGenericTitle(clean)) return;
        const key = clean.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        keywords.push(clean);
    };

    const pName = cleanLine(product.product_name || product.name || "");
    const pCategory = cleanLine(product.category || "");
    const cleanTitle = cleanLine(title || product.reel_hook || "");
    const cleanBiz = cleanLine(businessName || "");

    if (!isGenericTitle(pName)) addPhrase(pName);
    if (!isGenericTitle(pCategory)) addPhrase(pCategory);
    if (!isGenericTitle(cleanTitle) && cleanTitle.length <= 60) addPhrase(cleanTitle);
    if (!isGenericTitle(cleanBiz)) addPhrase(cleanBiz);

    // Pull meaningful single/two-word terms from product name, category, and caption first 220 chars
    const sourceText = [pName, pCategory, cleanTitle, String(caption || "").replace(/#[\p{L}\p{N}_]+/gu, " ").slice(0, 220)]
        .filter(Boolean)
        .join(" ");

    const words = sourceText
        .replace(/[^a-zA-Z0-9\s]/g, " ")
        .split(/\s+/)
        .map((w) => w.trim())
        .filter((w) => w.length >= 3 && !STOPWORDS.has(w.toLowerCase()) && !/^\d+$/.test(w));

    for (const w of words) {
        addPhrase(w);
        if (keywords.length >= 12) break;
    }

    return keywords;
}

export function buildSeoHashtags({
    product = {},
    caption = "",
    title = "",
    businessName = "",
    platform = "instagram",
    format = "post",
    targetCount = 7,
} = {}) {
    const existing = extractExistingHashtags(caption);
    const existingLower = new Set(existing.map((t) => t.toLowerCase()));
    const additions = [];

    const pushTag = (raw) => {
        const tag = raw.startsWith("#") ? raw : toHashtag(raw);
        if (!tag || tag.length < 3) return;
        const lower = tag.toLowerCase();
        if (existingLower.has(lower)) return;
        existingLower.add(lower);
        additions.push(tag);
    };

    const pName = cleanLine(product.product_name || product.name || "");
    const pCategory = cleanLine(product.category || "");
    const cleanBiz = cleanLine(businessName || "");

    // Tier 1: Exact niche / product / category search tags
    if (!isGenericTitle(pCategory)) {
        pushTag(pCategory);
        pushTag(`${pCategory} India`);
    }
    if (!isGenericTitle(pName)) {
        pushTag(pName);
        const nameWords = pName
            .replace(/[^a-zA-Z0-9\s]/g, " ")
            .split(/\s+/)
            .filter((w) => w.length >= 4 && !STOPWORDS.has(w.toLowerCase()));
        for (const w of nameWords.slice(0, 2)) pushTag(w);
    }

    // Tier 2: Extracted content keywords from caption/title
    const keywords = extractSeoKeywords({ product, caption, title, businessName });
    for (const kw of keywords.slice(0, 4)) {
        if (existing.length + additions.length >= targetCount - 2) break;
        pushTag(kw);
    }

    // Tier 3: Brand tag (if real business name is available)
    if (!isGenericTitle(cleanBiz)) {
        pushTag(cleanBiz);
    }

    // Tier 4: High-intent discovery tags tailored to format & platform
    const discoveryPool = format === "reel"
        ? (platform === "facebook"
            ? ["#FacebookReels", "#ShopLocalIndia", "#IndianBusiness", "#SmallBusinessIndia"]
            : ["#ReelsIndia", "#TrendingReels", "#ShopLocalIndia", "#SmallBusinessIndia"])
        : format === "carousel"
            ? ["#ShopOnlineIndia", "#ProductShowcase", "#LocalBusinessIndia", "#SmallBusinessIndia"]
            : ["#ShopLocalIndia", "#SmallBusinessIndia", "#BestQuality", "#LocalBusiness"];

    for (const tag of discoveryPool) {
        if (existing.length + additions.length >= targetCount) break;
        pushTag(tag);
    }

    return additions;
}

export function buildInstagramAltText({
    product = {},
    caption = "",
    title = "",
    businessName = "",
    slideIndex = null,
    totalSlides = null,
} = {}) {
    const pName = cleanLine(product.product_name || product.name || "");
    const pCategory = cleanLine(product.category || "");
    const pNotes = cleanLine(product.notes || product.description || "");
    const cleanTitle = cleanLine(title || "");
    const cleanBiz = cleanLine(businessName || "");
    const price = Number(product.price || 0);

    const parts = [];
    if (slideIndex && totalSlides && totalSlides > 1) {
        parts.push(`Slide ${slideIndex} of ${totalSlides}:`);
    }

    if (!isGenericTitle(pName)) {
        parts.push(pCategory && !isGenericTitle(pCategory) ? `${pName} (${pCategory})` : pName);
    } else if (!isGenericTitle(cleanTitle)) {
        parts.push(cleanTitle);
    } else {
        const firstLine = cleanLine(String(caption || "").split("\n")[0] || "")
            .replace(/#[\p{L}\p{N}_]+/gu, "")
            .trim();
        if (firstLine) parts.push(firstLine.slice(0, 140));
    }

    if (cleanBiz && !isGenericTitle(cleanBiz)) {
        parts.push(`by ${cleanBiz}`);
    }
    if (price > 0) {
        parts.push(`priced at ${formatINR(price)}`);
    }
    if (pNotes && !parts.join(" ").toLowerCase().includes(pNotes.slice(0, 30).toLowerCase())) {
        parts.push(pNotes.slice(0, 140));
    }

    const summary = cleanLine(parts.join(" — "));
    if (!summary) return "";

    const suffix = "Available to order via DM or message.";
    const combined = summary.toLowerCase().includes("order") ? summary : `${summary.replace(/\.+$/, "")}. ${suffix}`;
    return combined.slice(0, 480);
}

export function buildFacebookVideoTitle({
    product = {},
    caption = "",
    title = "",
    businessName = "",
} = {}) {
    const pName = cleanLine(product.product_name || product.name || "");
    const pCategory = cleanLine(product.category || "");
    const cleanTitle = cleanLine(title || product.reel_hook || "");
    const cleanBiz = cleanLine(businessName || "");

    let base = "";
    if (!isGenericTitle(pName)) {
        base = pCategory && !isGenericTitle(pCategory) ? `${pName} | ${pCategory}` : pName;
    } else if (!isGenericTitle(cleanTitle)) {
        base = cleanTitle;
    } else {
        const firstLine = cleanLine(String(caption || "").split("\n")[0] || "")
            .replace(/#[\p{L}\p{N}_]+/gu, "")
            .replace(/[^\p{L}\p{N}\s|&₹.,!?+-]/gu, "")
            .trim();
        base = firstLine;
    }

    if (!base) return "";
    if (cleanBiz && !isGenericTitle(cleanBiz) && !base.toLowerCase().includes(cleanBiz.toLowerCase())) {
        const withBiz = `${base} | ${cleanBiz}`;
        if (withBiz.length <= 95) return withBiz;
    }
    return base.slice(0, 95);
}

/**
 * Default ORVA Social SEO optimizer — automatically runs on every Instagram & Facebook
 * post, carousel, video, and reel so every publish is search-indexed, keyword-ready,
 * conversion-focused, and has balanced 5-8 SEO hashtags without altering the user's message.
 */
export function optimizeSocialCaptionForSeo({
    caption = "",
    product = {},
    title = "",
    businessName = "",
    platform = "instagram",
    format = "post",
    allowEmptyCaption = false,
} = {}) {
    const rawCaption = String(caption || "").trim();
    const pName = cleanLine(product.product_name || product.name || "");
    const pCategory = cleanLine(product.category || "");
    const pNotes = cleanLine(product.notes || product.description || "");
    const cleanBiz = cleanLine(businessName || "");
    const price = Number(product.price || 0);
    const maxLen = platform === "instagram" ? 2150 : 3800;

    let body = rawCaption;

    // If caption is empty, build a clean SEO caption whenever we have real product/business details
    if (!body) {
        if (allowEmptyCaption && isGenericTitle(pName) && isGenericTitle(title)) {
            return "";
        }
        const headline = !isGenericTitle(pName)
            ? (pCategory && !isGenericTitle(pCategory) ? `${pName} — ${pCategory}` : pName)
            : (!isGenericTitle(title) ? cleanLine(title) : "Featured Collection");

        const lines = [headline];
        if (price > 0) lines.push(`Price: ${formatINR(price)}`);
        if (pNotes) lines.push(pNotes.slice(0, 220));
        if (cleanBiz && !isGenericTitle(cleanBiz)) lines.push(`Available at ${cleanBiz}.`);
        body = lines.join("\n");
    }

    // 1. Ensure a clear buyer-intent conversion CTA exists (drives DMs, saves, shares & sales)
    const hasCta = CTA_PATTERNS.some((pattern) => pattern.test(body));
    const sections = [body];
    if (!hasCta) {
        const ctaLine = format === "reel"
            ? (platform === "facebook"
                ? "Message us or comment below to order & check availability."
                : "Save this Reel & DM us to order or enquire today.")
            : (platform === "facebook"
                ? "Message us on Facebook or WhatsApp to order today."
                : "DM us to order or enquire — fast response guaranteed.");
        sections.push(ctaLine);
    }

    // 2. Ensure balanced SEO hashtags (5-8 targeted tags; never spammy walls, never duplicates)
    const existingTags = extractExistingHashtags(body);
    if (existingTags.length < 5) {
        const addedTags = buildSeoHashtags({
            product,
            caption: body,
            title,
            businessName: cleanBiz,
            platform,
            format,
            targetCount: 7,
        });
        if (addedTags.length) {
            sections.push(addedTags.join(" "));
        }
    }

    const finalText = sections.filter(Boolean).join("\n\n").trim();
    return finalText.length <= maxLen ? finalText : finalText.slice(0, maxLen).trim();
}

/**
 * Shared SEO instructions injected into all ORVA AI caption/reel/marketing prompts
 * so AI-generated copy is SEO-compatible from the very first draft.
 */
export function seoPromptGuidelines({ channel = "instagram", format = "post", businessName = "" } = {}) {
    const isReel = format === "reel" || format === "video";
    const platformLabel = channel === "facebook" || channel === "facebook_page" ? "Facebook" : "Instagram";
    return [
        `SEO & Discovery Rules (${platformLabel} ${isReel ? "Reel/Video" : "Post"} — ALWAYS apply by default):`,
        "- Line 1 (Searchable Hook): Start with clear buyer-search keywords (what the product/service is + key benefit/category) so Instagram/Facebook search indexes it immediately.",
        "- Body Keywords: Naturally include searchable product/service terms, category, use-case, and local Indian buyer intent (e.g., quality, delivery, showroom/store availability) without keyword stuffing.",
        businessName ? `- Brand Identity: Naturally reference the business name "${businessName}" where helpful for brand search.` : "",
        isReel
            ? "- Engagement Signal CTA: End with a crisp action prompt encouraging DMs, saves, or comments (e.g., 'Save this Reel & DM to order')."
            : "- Conversion CTA: Include a clear buyer action prompt (DM, WhatsApp, visit store, or message to order/enquire).",
        "- SEO Hashtags: Include 6-8 exact-match, high-intent hashtags (mix of product/niche tags + category tags + Indian buyer-discovery tags). Avoid generic spam walls.",
    ].filter(Boolean).join("\n");
}

const PLACEHOLDER_BUSINESS_NAMES = new Set([
    "xyz", "abc", "test", "testing", "demo", "sample", "none", "na", "n/a",
    "asdf", "qwerty", "shop", "store", "my shop", "my store", "business", "temp", "dummy",
]);

function sanitizeSeoBusinessName(raw = "") {
    const cleaned = cleanLine(raw);
    if (!cleaned || cleaned.length < 3) return "";
    if (PLACEHOLDER_BUSINESS_NAMES.has(cleaned.toLowerCase())) return "";
    return cleaned;
}

/**
 * Best-effort lookup of the client's business name for automatic Brand SEO.
 * Ignores placeholder test names (like "xyz", "test", "demo") so live posts stay professional.
 */
export async function loadBusinessSeoName(supabase, userId, connection = null) {
    const fromConn = sanitizeSeoBusinessName(connection?.external_account_name || connection?.account_name || "");
    if (!supabase || !userId) return fromConn;

    try {
        const { data } = await supabase
            .from("client_applications")
            .select("business_name")
            .eq("client_id", userId)
            .order("updated_at", { ascending: false })
            .limit(1)
            .maybeSingle();
        const appName = sanitizeSeoBusinessName(data?.business_name || "");
        if (appName) return appName;
    } catch {}

    return fromConn;
}
