import { NextResponse } from "next/server";
import { createSupabaseUserClient, getAuthenticatedUser } from "../../../lib/supabaseServer";
import { buildSeoHashtags, loadBusinessSeoName, seoPromptGuidelines } from "../../../lib/socialSeo";

export const runtime = "nodejs";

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

function normalizeResult(value = {}, index = 1, { mediaKind = "image", businessName = "" } = {}) {
    const fallbackTitle = `Marketing Post ${String(index).padStart(2, "0")}`;
    const title = sanitizeText(value.title).slice(0, 90) || fallbackTitle;
    const caption = sanitizeText(value.caption).slice(0, 560) || "";
    const cta = sanitizeText(value.cta).slice(0, 80) || "DM or message us to order / know more";
    const rawHashtags = sanitizeText(value.hashtags).slice(0, 200);
    const extraSeoTags = buildSeoHashtags({
        title,
        caption: `${title} ${caption} ${rawHashtags}`,
        businessName,
        platform: "instagram",
        format: mediaKind === "video" ? "reel" : "post",
        targetCount: 7,
    });
    const hashtags = sanitizeText(`${rawHashtags} ${extraSeoTags.join(" ")}`).slice(0, 220) || "#ShopLocalIndia #SmallBusinessIndia #DigitalGrowth";
    return {
        seoOptimized: true,
        title,
        caption,
        cta,
        hashtags,
    };
}

export async function POST(request) {
    try {
        const { user, token, error: authError } = await getAuthenticatedUser(request);
        if (authError || !user) {
            return NextResponse.json({ error: authError || "Not authenticated." }, { status: 401 });
        }

        const body = await request.json().catch(() => ({}));
        const imageUrl = String(body.image_url || "");
        const mediaKind = body.media_kind === "video" ? "video" : "image";
        const index = Number(body.index || 1);
        const context = sanitizeText(body.context || "");
        const hasValidImage = imageUrl.startsWith("data:image/");

        if (!hasValidImage && mediaKind !== "video") {
            return NextResponse.json({ error: "Upload a valid marketing image or video first." }, { status: 400 });
        }

        const supabase = token ? createSupabaseUserClient(token) : null;
        const businessName = await loadBusinessSeoName(supabase, user.id);

        if (!process.env.OPENAI_API_KEY) {
            return NextResponse.json({
                configured: false,
                ...normalizeResult({}, index, { mediaKind, businessName }),
                warning: "AI content reading is not configured. Add OPENAI_API_KEY to enable AI-based marketing captions.",
            });
        }

        const promptText = [
            "You help ORVA create high-converting, SEO-optimized social media captions for small businesses.",
            mediaKind === "video"
                ? "This is a marketing Video / Reel uploaded by the user. Write a scroll-stopping, search-indexed Reel hook, crisp keyword-rich caption, clear conversion CTA, and 6-8 targeted SEO Reel hashtags."
                : "Read the image visually. Do not use the uploaded filename.",
            hasValidImage && mediaKind === "video"
                ? "A preview frame from the uploaded video is attached — read what is visible in the video frame to make the caption specific and relevant."
                : "",
            context ? `Extra context from user: ${context}.` : "",
            "Create SEO-ready copy for Instagram and Facebook marketing campaigns.",
            seoPromptGuidelines({ channel: "instagram", format: mediaKind === "video" ? "reel" : "post", businessName }),
            "If the visual is an ORVA feature graphic or promo video, explain that feature clearly for business owners.",
            "If it shows a product, service, offer, event, or brand message, describe that specific thing using natural buyer-search terms.",
            "Do not invent exact discounts, ingredients, claims, brand names, prices, dates, or guarantees unless visible.",
            "Avoid generic lines like 'your customers are online'. Make the caption specific, searchable, and compelling.",
            "Use a confident, simple, sales-friendly tone for Indian local businesses.",
            "Return only valid JSON in this exact shape:",
            '{"title":"","caption":"","cta":"","hashtags":""}',
        ].filter(Boolean).join("\n");

        const contentParts = [{ type: "input_text", text: promptText }];
        if (hasValidImage) {
            contentParts.push({ type: "input_image", image_url: imageUrl });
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
                        content: contentParts,
                    },
                ],
            }),
        });

        if (!response.ok) {
            const errorText = await response.text();
            return NextResponse.json(
                { error: errorText || "Could not read this marketing image.", ...normalizeResult({}, index) },
                { status: response.status }
            );
        }

        const payload = await response.json();
        const outputText =
            payload.output_text ||
            payload.output
                ?.flatMap((item) => item.content || [])
                ?.map((item) => item.text || "")
                ?.join("\n") ||
            "";

        return NextResponse.json({
            configured: true,
            ...normalizeResult(parseJsonObject(outputText), index, { mediaKind, businessName }),
        });
    } catch (error) {
        return NextResponse.json(
            { error: error.message || "Could not read this marketing image." },
            { status: 500 }
        );
    }
}
