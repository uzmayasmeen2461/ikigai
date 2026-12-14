import { NextResponse } from "next/server";
import { createSupabaseUserClient, getAuthenticatedUser } from "../../../lib/supabaseServer";
import { formatINR } from "../../../lib/pricing";
import { buildSeoHashtags, loadBusinessSeoName, seoPromptGuidelines } from "../../../lib/socialSeo";

export const runtime = "nodejs";

function cleanText(value = "", limit = 260) {
    return String(value || "").replace(/\s+/g, " ").trim().slice(0, limit);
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

function fallbackReelCopy({ name = "ORVA Reel", price = "", businessName = "" } = {}) {
    const cleanName = cleanText(name, 80) || "ORVA Reel";
    const priceText = price ? ` at ${formatINR(price)}` : "";
    const seoTags = buildSeoHashtags({
        product: { product_name: cleanName },
        caption: cleanName,
        businessName,
        platform: "instagram",
        format: "reel",
        targetCount: 7,
    });
    return {
        configured: false,
        seoOptimized: true,
        hook: `${cleanName} — Must-See Showcase`,
        title: cleanName,
        caption: `${cleanName} is now available${priceText}.\nSave this Reel & DM or message us to order today.`,
        hashtags: seoTags.join(" ") || "#ReelsIndia #ShopLocalIndia #SmallBusinessIndia #NewArrival",
        cta: "Save & DM to order",
    };
}

export async function POST(request) {
    const { user, token, error: authError } = await getAuthenticatedUser(request);
    if (authError || !user) return NextResponse.json({ error: authError || "Not authenticated." }, { status: 401 });

    const body = await request.json().catch(() => ({}));
    const imageUrl = String(body.image_url || "");
    const name = cleanText(body.name || "ORVA Reel", 80);
    const price = String(body.price || "").trim();
    const currentCaption = cleanText(body.current_caption || "", 500);

    if (!imageUrl.startsWith("data:image/")) {
        return NextResponse.json({ error: "Could not read the reel preview frame. Upload a video and try again." }, { status: 400 });
    }

    const supabase = token ? createSupabaseUserClient(token) : null;
    const businessName = await loadBusinessSeoName(supabase, user.id);

    if (!process.env.OPENAI_API_KEY) {
        return NextResponse.json({
            ...fallbackReelCopy({ name, price, businessName }),
            warning: "AI video-frame reading is not configured. Add OPENAI_API_KEY to enable reel-specific captions.",
        });
    }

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
                        {
                            type: "input_text",
                            text: [
                                "You write short, SEO-optimized Reel copy for ORVA, a local-business inventory-to-digital-presence SaaS.",
                                "Analyze this frame from the uploaded reel and write search-friendly content that matches what is visibly shown.",
                                "Do not claim details that are not visible. Do not mention AI. Keep it suitable for an Indian local business.",
                                seoPromptGuidelines({ channel: "instagram", format: "reel", businessName }),
                                "Return only valid JSON in this shape:",
                                '{"title":"","hook":"","caption":"","hashtags":"","cta":""}',
                                "",
                                "Known user-entered context:",
                                `Title/name: ${name || "Not provided"}`,
                                `Price/offer: ${price ? formatINR(price) : "Not provided"}`,
                                businessName ? `Business Name: ${businessName}` : "",
                                currentCaption ? `Existing caption draft to improve: ${currentCaption}` : "",
                            ].filter(Boolean).join("\n"),
                        },
                        { type: "input_image", image_url: imageUrl },
                    ],
                },
            ],
        }),
    });

    if (!response.ok) {
        const text = await response.text();
        return NextResponse.json({ error: text || "Could not generate reel content.", ...fallbackReelCopy({ name, price }) }, { status: response.status });
    }

    const payload = await response.json();
    const outputText =
        payload.output_text ||
        payload.output
            ?.flatMap((item) => item.content || [])
            ?.map((item) => item.text || "")
            ?.join("\n")
            ?.trim() ||
        "";
    const parsed = parseJsonObject(outputText);
    const fallback = fallbackReelCopy({ name, price, businessName });
    const finalTitle = cleanText(parsed.title, 80) || fallback.title;
    const finalCaption = String(parsed.caption || fallback.caption).trim().slice(0, 700);
    const rawTags = cleanText(parsed.hashtags, 200) || "";
    const extraTags = buildSeoHashtags({
        product: { product_name: finalTitle },
        caption: `${finalTitle} ${finalCaption} ${rawTags}`,
        businessName,
        platform: "instagram",
        format: "reel",
        targetCount: 7,
    });
    const combinedTags = cleanText(`${rawTags} ${extraTags.join(" ")}`, 220) || fallback.hashtags;

    return NextResponse.json({
        configured: true,
        seoOptimized: true,
        title: finalTitle,
        hook: cleanText(parsed.hook, 90) || fallback.hook,
        caption: finalCaption,
        hashtags: combinedTags,
        cta: cleanText(parsed.cta, 45) || fallback.cta,
    });
}
