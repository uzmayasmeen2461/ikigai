import { NextResponse } from "next/server";
import { getUserRole } from "../../../lib/onboarding";
import { createSupabaseServiceRole, getAuthenticatedUser, hasSupabaseServiceRoleKey } from "../../../lib/supabaseServer";
import { generateProductCode, normalizeInventoryStatus } from "../../../lib/inventory";
import { isInlineImageUrl, uploadProductImageIfNeeded } from "../../../lib/productImageStorage";
import { buildSeoHashtags, optimizeSocialCaptionForSeo, seoPromptGuidelines } from "../../../lib/socialSeo";
import { nowISTISOString } from "../../../lib/istDate";
import { formatINR } from "../../../lib/pricing";

export const runtime = "nodejs";
export const maxDuration = 60;

function sanitizeText(value = "") {
    return String(value || "").replace(/\s+/g, " ").trim();
}

function parseJsonObject(text = "") {
    const cleaned = String(text || "")
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/```$/i, "")
        .trim();
    try {
        return JSON.parse(cleaned);
    } catch {
        const match = cleaned.match(/\{[\s\S]*\}/);
        if (!match) return {};
        try {
            return JSON.parse(match[0]);
        } catch {
            return {};
        }
    }
}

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
        let appMeta = user?.app_metadata || {};
        try {
            const { data: fresh } = await supabase.auth.admin.getUserById(user.id);
            if (fresh?.user?.app_metadata) appMeta = fresh.user.app_metadata;
        } catch {}
        if (!appMeta.business_pro_enabled) {
            return { ok: false, status: 403, error: "Business Pro Studio requires admin activation." };
        }
    }

    return { ok: true, user, role, supabase };
}

function scoreFilenameFallback(filename = "", products = []) {
    const cleanFile = sanitizeText(filename)
        .replace(/\.[a-z0-9]+$/i, "")
        .toLowerCase();
    const tokens = cleanFile.split(/[^a-z0-9]+/).filter((t) => t.length >= 2);
    if (!tokens.length || !products.length) return null;

    let best = null;
    let bestScore = 0;

    for (const p of products) {
        const sku = String(p.productId || "").toLowerCase();
        const name = String(p.name || "").toLowerCase();
        const cat = String(p.category || "").toLowerCase();

        let score = 0;
        if (sku && cleanFile.includes(sku) && sku.length >= 3) score += 100;
        for (const t of tokens) {
            if (sku && sku === t) score += 60;
            if (name.includes(t)) score += 18;
            if (cat.includes(t)) score += 8;
        }
        if (score > bestScore) {
            bestScore = score;
            best = p;
        }
    }

    return bestScore >= 18 ? best : null;
}

function buildFallbackResult({ matchedProduct, businessName = "" }) {
    const title = matchedProduct?.name || "Featured Catalog Item";
    const category = matchedProduct?.category || "General";
    const priceLine = matchedProduct?.price ? `Price: ${formatINR(matchedProduct.price)}` : "";
    const description = matchedProduct
        ? `${title} (${category}) — quality pick available now at ${businessName || "our store"}.`
        : `Featured ${category.toLowerCase()} item available now at ${businessName || "our store"}.`;

    const baseDraft = [title, description, priceLine].filter(Boolean).join("\n");
    const igCaption = optimizeSocialCaptionForSeo({
        caption: baseDraft,
        product: { product_name: title, category, price: matchedProduct?.price || 0, notes: description },
        businessName,
        platform: "instagram",
        format: "post",
    });
    const fbCaption = optimizeSocialCaptionForSeo({
        caption: baseDraft,
        product: { product_name: title, category, price: matchedProduct?.price || 0, notes: description },
        businessName,
        platform: "facebook",
        format: "post",
    });
    const tags = buildSeoHashtags({
        title,
        caption: `${title} ${description}`,
        businessName,
        platform: "instagram",
        format: "post",
        targetCount: 7,
    }).join(" ");

    return {
        matchedProductId: matchedProduct?.id || null,
        confidence: matchedProduct ? "medium" : "low",
        matchReason: matchedProduct
            ? `Matched by product name/code with "${matchedProduct.name}".`
            : "Could not match automatically — choose a product or save as a new item.",
        title,
        category,
        description,
        instagramCaption: igCaption,
        facebookCaption: fbCaption,
        whatsappCopy: [title, priceLine, description, "Reply here to order."].filter(Boolean).join("\n"),
        hashtags: tags,
    };
}

/**
 * POST /api/business-pro/auto-map-photos
 * Visually scans an uploaded photo with AI Vision (ignoring random phone filenames like IMG_4821.jpg),
 * matches it to the right product in the user's catalog list, and generates title, description &
 * ready-to-publish Instagram, Facebook & WhatsApp captions.
 */
export async function POST(request) {
    try {
        const auth = await authorizeBusinessPro(request);
        if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

        const body = await request.json().catch(() => ({}));
        const imageDataUrl = String(body.imageDataUrl || "").trim();
        const filename = sanitizeText(body.filename || "");
        const businessName = sanitizeText(body.businessName || "");
        const catalogProducts = Array.isArray(body.products) ? body.products.slice(0, 250) : [];

        if (!imageDataUrl.startsWith("data:image/")) {
            return NextResponse.json({ error: "A valid image is required." }, { status: 400 });
        }

        if (!process.env.OPENAI_API_KEY) {
            const matched = scoreFilenameFallback(filename, catalogProducts);
            return NextResponse.json({
                configured: false,
                ...buildFallbackResult({ matchedProduct: matched, businessName }),
            });
        }

        const catalogListText = catalogProducts.length
            ? catalogProducts
                .map((p, idx) => {
                    const priceStr = Number(p.price || 0) > 0 ? `Rs ${Math.round(Number(p.price))}` : "Price TBD";
                    const imgNote = p.hasImage ? "[already has photo]" : "[needs photo]";
                    return `${idx + 1}. ID="${p.id}" | SKU="${p.productId || ""}" | Name="${p.name}" | Category="${p.category || "General"}" | ${priceStr} | ${imgNote}`;
                })
                .join("\n")
            : "(Catalog is currently empty — treat as a brand new item and set matchedProductId to null)";

        const promptText = [
            "You are ORVA's intelligent visual catalog matcher and marketing copywriter for Indian businesses.",
            "Task 1 — VISUAL PRODUCT MATCHING:",
            "- Visually inspect the attached product/service photo carefully. DO NOT rely on random phone filenames like IMG_4821.jpg or WhatsApp Image.",
            "- Compare what you actually see in the photo against the user's uploaded catalog list below.",
            "- Pick the exact best matching product ID from the catalog list (prefer items marked [needs photo] when two items are equally similar).",
            "- Only return matchedProductId = null if the photo clearly does NOT match ANY item in the catalog list.",
            "",
            "Task 2 — READY-TO-SELL CONTENT:",
            "- Write a clean, appealing product title (if matched, keep it aligned with the catalog product name so billing & marketing stay consistent).",
            "- Write a crisp 2-line product description highlighting visible details, build/style, and use-case.",
            "- Write a ready-to-publish Instagram caption, Facebook Page caption, WhatsApp sales blurb, and 6-8 targeted hashtags.",
            seoPromptGuidelines({ channel: "instagram", format: "post", businessName }),
            "- Do NOT invent fake prices, warranties, or discounts not visible or listed. If the matched product has a listed price, you may mention it naturally.",
            "- Keep the tone warm, clear, and sales-friendly for Indian customers.",
            "",
            `Business Name: ${businessName || "Our Store"}`,
            filename ? `Uploaded filename (low priority hint only if clearly a SKU/name): ${filename}` : "",
            "",
            "USER CATALOG LIST:",
            catalogListText,
            "",
            "Return ONLY valid JSON with this exact shape:",
            JSON.stringify({
                matchedProductId: "exact ID string from the list above, or null if no product matches",
                confidence: "high | medium | low",
                matchReason: "short 1-sentence note of what you saw in the image and why it matches (or why it is a new item)",
                title: "clean product title (max 85 chars)",
                category: "product category (max 40 chars)",
                description: "2-line product description (max 220 chars)",
                instagramCaption: "ready-to-post Instagram caption without hashtags (max 450 chars)",
                facebookCaption: "ready-to-post Facebook Page caption (max 450 chars)",
                whatsappCopy: "short WhatsApp catalog message (max 240 chars)",
                hashtags: "#Tag1 #Tag2 #Tag3 #Tag4 #Tag5 #Tag6",
            }),
        ].filter(Boolean).join("\n");

        const response = await fetch("https://api.openai.com/v1/responses", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                model: process.env.OPENAI_VISION_MODEL || "gpt-4.1-mini",
                input: [
                    {
                        role: "user",
                        content: [
                            { type: "input_text", text: promptText },
                            { type: "input_image", image_url: imageDataUrl },
                        ],
                    },
                ],
            }),
        });

        if (!response.ok) {
            const matched = scoreFilenameFallback(filename, catalogProducts);
            return NextResponse.json({
                configured: true,
                warning: "AI scan temporarily unavailable; used quick match.",
                ...buildFallbackResult({ matchedProduct: matched, businessName }),
            });
        }

        const payload = await response.json();
        const outputText =
            payload.output_text ||
            payload.output
                ?.flatMap((item) => item.content || [])
                ?.map((item) => item.text || "")
                ?.join("\n") ||
            "";

        const parsed = parseJsonObject(outputText);
        const validIds = new Set(catalogProducts.map((p) => String(p.id)));
        let matchedProductId = parsed.matchedProductId && validIds.has(String(parsed.matchedProductId))
            ? String(parsed.matchedProductId)
            : null;

        const matchedProduct = matchedProductId
            ? catalogProducts.find((p) => String(p.id) === matchedProductId) || null
            : null;

        const title = sanitizeText(parsed.title || matchedProduct?.name || "Featured Product").slice(0, 90);
        const category = sanitizeText(parsed.category || matchedProduct?.category || "General").slice(0, 50);
        const description = sanitizeText(parsed.description).slice(0, 260) || `${title} available now at ${businessName || "our store"}.`;
        const rawHashtags = sanitizeText(parsed.hashtags).slice(0, 220);
        const extraTags = buildSeoHashtags({
            title,
            caption: `${title} ${description} ${rawHashtags}`,
            businessName,
            platform: "instagram",
            format: "post",
            targetCount: 7,
        });
        const hashtags = sanitizeText(rawHashtags || extraTags.join(" ")).slice(0, 240);

        const rawIg = sanitizeText(parsed.instagramCaption).slice(0, 540);
        const instagramCaption = rawIg
            ? `${rawIg}${hashtags ? `\n\n${hashtags}` : ""}`
            : optimizeSocialCaptionForSeo({
                caption: `${title}\n${description}`,
                product: { product_name: title, category, price: matchedProduct?.price || 0, notes: description },
                businessName,
                platform: "instagram",
                format: "post",
            });

        const rawFb = sanitizeText(parsed.facebookCaption).slice(0, 540);
        const facebookCaption = rawFb || instagramCaption;
        const whatsappCopy = sanitizeText(parsed.whatsappCopy).slice(0, 300) || `${title}\n${description}\nReply here to order.`;

        const confidence = ["high", "medium", "low"].includes(String(parsed.confidence || "").toLowerCase())
            ? String(parsed.confidence).toLowerCase()
            : matchedProduct
                ? "medium"
                : "low";

        return NextResponse.json({
            configured: true,
            matchedProductId,
            confidence,
            matchReason: sanitizeText(parsed.matchReason).slice(0, 180) || (
                matchedProduct
                    ? `Visually matched to "${matchedProduct.name}".`
                    : "Detected a new item not in your current catalog list."
            ),
            title,
            category,
            description,
            instagramCaption,
            facebookCaption,
            whatsappCopy,
            hashtags,
        });
    } catch (error) {
        return NextResponse.json(
            { error: error?.message || "Could not analyze photo." },
            { status: 500 }
        );
    }
}

async function upsertProductContentOutputs(supabase, { userId, productId, title, category, instagramCaption, facebookCaption, whatsappCopy, hashtags }) {
    try {
        const { data: existing } = await supabase
            .from("product_content_outputs")
            .select("id")
            .eq("product_id", productId)
            .eq("client_id", userId)
            .is("task_id", null)
            .order("updated_at", { ascending: false })
            .limit(1)
            .maybeSingle();

        const values = {
            product_id: productId,
            client_id: userId,
            task_id: null,
            status: "draft",
            created_by: userId,
            instagram_caption: instagramCaption || "",
            instagram_hashtags: instagramCaption && instagramCaption.includes("#") ? "" : (hashtags || ""),
            facebook_title: title || "",
            facebook_description: facebookCaption || instagramCaption || "",
            facebook_category: category || "General",
            whatsapp_title: title || "",
            whatsapp_description: whatsappCopy || "",
            updated_at: nowISTISOString(),
        };

        if (existing?.id) {
            await supabase.from("product_content_outputs").update(values).eq("id", existing.id);
        } else {
            await supabase.from("product_content_outputs").insert(values);
        }
    } catch {
        // Non-blocking if product_content_outputs table is unavailable
    }
}

/**
 * PUT /api/business-pro/auto-map-photos
 * Applies all confirmed photo mappings in bulk:
 * - Uploads each photo to Supabase Storage
 * - Attaches photo + AI description/title to the matched universal `products` row (or creates a new product)
 * - Saves ready-to-post IG, FB & WhatsApp captions in `product_content_outputs`
 */
export async function PUT(request) {
    try {
        const auth = await authorizeBusinessPro(request);
        if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
        const { user, supabase } = auth;

        const body = await request.json().catch(() => ({}));
        const mappings = Array.isArray(body.mappings) ? body.mappings.slice(0, 60) : [];
        if (!mappings.length) {
            return NextResponse.json({ error: "No photo mappings provided." }, { status: 400 });
        }

        const updatedProducts = [];
        const createdProducts = [];
        const errors = [];

        for (let idx = 0; idx < mappings.length; idx += 1) {
            const item = mappings[idx] || {};
            const rawImg = String(item.imageDataUrl || "").trim();
            const title = sanitizeText(item.title || "Featured Product").slice(0, 140);
            const category = sanitizeText(item.category || "General").slice(0, 60);
            const description = sanitizeText(item.description || "").slice(0, 400);
            const instagramCaption = String(item.instagramCaption || "").trim();
            const facebookCaption = String(item.facebookCaption || instagramCaption || "").trim();
            const whatsappCopy = String(item.whatsappCopy || description || "").trim();
            const hashtags = sanitizeText(item.hashtags || "");
            const applyTitle = item.applyTitle === true;

            try {
                let publicImg = null;
                if (rawImg && isInlineImageUrl(rawImg)) {
                    publicImg = await uploadProductImageIfNeeded(rawImg, {
                        userId: user.id,
                        productId: item.productId || `automap-${Date.now()}-${idx}`,
                        label: "product",
                    });
                } else if (/^https?:\/\//i.test(rawImg)) {
                    publicImg = rawImg;
                }

                if (item.action === "map" && item.productId) {
                    const { data: existing } = await supabase
                        .from("products")
                        .select("*")
                        .eq("id", item.productId)
                        .maybeSingle();

                    if (!existing || (existing.user_id !== user.id && existing.client_id !== user.id)) {
                        errors.push(`Product ${item.productId} not found.`);
                        continue;
                    }

                    const patch = {
                        updated_at: nowISTISOString(),
                    };
                    if (publicImg) {
                        patch.image_url = publicImg;
                        patch.cleaned_image_url = publicImg;
                    }
                    if (description) {
                        patch.notes = description;
                        patch.description = description;
                    }
                    if (applyTitle && title) {
                        patch.name = title;
                        patch.product_name = title;
                    }

                    const { data: updated, error: updErr } = await supabase
                        .from("products")
                        .update(patch)
                        .eq("id", existing.id)
                        .select("*")
                        .single();

                    if (updErr) {
                        errors.push(updErr.message || `Could not update ${existing.name}.`);
                        continue;
                    }

                    await upsertProductContentOutputs(supabase, {
                        userId: user.id,
                        productId: updated.id,
                        title: applyTitle ? title : (updated.product_name || updated.name || title),
                        category: updated.category || category,
                        instagramCaption,
                        facebookCaption,
                        whatsappCopy,
                        hashtags,
                    });

                    updatedProducts.push({
                        ...updated,
                        saved_instagram_caption: instagramCaption,
                        saved_facebook_caption: facebookCaption,
                    });
                } else {
                    const sku = generateProductCode(title, idx + 1);
                    const stock = 10;
                    const price = Math.max(0, Math.round(Number(item.price || 0)));

                    const { data: created, error: insErr } = await supabase
                        .from("products")
                        .insert({
                            user_id: user.id,
                            client_id: user.id,
                            product_name: title,
                            name: title,
                            sku,
                            product_code: sku,
                            category,
                            price,
                            stock,
                            status: normalizeInventoryStatus(stock),
                            notes: description,
                            description,
                            image_url: publicImg,
                            cleaned_image_url: publicImg,
                            updated_at: nowISTISOString(),
                        })
                        .select("*")
                        .single();

                    if (insErr) {
                        errors.push(insErr.message || `Could not create ${title}.`);
                        continue;
                    }

                    await upsertProductContentOutputs(supabase, {
                        userId: user.id,
                        productId: created.id,
                        title,
                        category,
                        instagramCaption,
                        facebookCaption,
                        whatsappCopy,
                        hashtags,
                    });

                    createdProducts.push({
                        ...created,
                        saved_instagram_caption: instagramCaption,
                        saved_facebook_caption: facebookCaption,
                    });
                }
            } catch (rowErr) {
                errors.push(rowErr?.message || `Could not process photo #${idx + 1}.`);
            }
        }

        return NextResponse.json({
            ok: updatedProducts.length + createdProducts.length > 0,
            updatedProducts,
            createdProducts,
            errors,
        });
    } catch (error) {
        return NextResponse.json(
            { error: error?.message || "Could not save mapped photos." },
            { status: 500 }
        );
    }
}
