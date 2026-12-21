import { NextResponse } from "next/server";
import { createSupabaseUserClient, getAuthenticatedUser } from "../../../lib/supabaseServer";
import { loadBusinessSeoName } from "../../../lib/socialSeo";
import { formatINR } from "../../../lib/pricing";

export const runtime = "nodejs";
export const maxDuration = 60;

function cleanStr(val = "", max = 1200) {
    return String(val || "").replace(/\s+/g, " ").trim().slice(0, max);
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
        if (!match) return null;
        try {
            return JSON.parse(match[0]);
        } catch {
            return null;
        }
    }
}

async function callOpenAiJson(systemPrompt, userPrompt) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) return null;

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
            model: "gpt-4.1-mini",
            temperature: 0.7,
            response_format: { type: "json_object" },
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: userPrompt },
            ],
        }),
    });

    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    const content = data?.choices?.[0]?.message?.content || "";
    return parseJsonObject(content);
}

function buildFallbackResult(mode, ctx) {
    const prodName = ctx.selectedProduct?.name || ctx.offerText || "your featured offer";
    const prodPrice = ctx.selectedProduct?.price ? formatINR(ctx.selectedProduct.price) : "best price";
    const biz = ctx.businessName || "our store";
    const city = ctx.city || "your city";

    if (mode === "ads") {
        return {
            summary: `3 ready-to-launch Meta & Google Ad angles for ${prodName} (${ctx.goal}) at ${ctx.budget}.`,
            angles: [
                {
                    title: "Angle 1 — Direct Value & Fast WhatsApp Order",
                    hook: `Looking for ${prodName} in ${city}? Get genuine quality at ${prodPrice}!`,
                    primaryCopy: `Upgrade today with ${prodName} from ${biz}. Trusted local service, transparent pricing (${prodPrice}), and instant WhatsApp support. Tap Send Message to check live availability or reserve yours today.`,
                    headline: `${prodName} — Starting ${prodPrice}`,
                    cta: "Send WhatsApp Message",
                    targeting: `${city} (+12 km radius) · Age 22–52 · Engaged Shoppers & Local Buyers`,
                    googleKeywords: [`${prodName} near me`, `buy ${prodName} ${city}`, `${biz} ${prodName} price`],
                },
                {
                    title: "Angle 2 — Problem / Solution Story",
                    hook: `Stop overpaying or waiting weeks — ${prodName} is ready right now in ${city}.`,
                    primaryCopy: `Why settle for guesswork when you can inspect, compare, and order ${prodName} directly from ${biz}? Message us on WhatsApp for quick photos, exact quote, and same-day dispatch.`,
                    headline: `Ready Stock in ${city} · Fast Pickup`,
                    cta: "Get Quote on WhatsApp",
                    targeting: `Local Homeowners, Business Owners & Lookalike Instagram Engagers in ${city}`,
                    googleKeywords: [`best ${prodName} shop ${city}`, `${prodName} dealer near me`, `${prodName} wholesale price`],
                },
                {
                    title: "Angle 3 — Urgency & Limited Stock Offer",
                    hook: `Limited batch alert: ${prodName} moving fast this week!`,
                    primaryCopy: `Our customers love ${prodName} — and this week's stock is almost gone. Message ${biz} on WhatsApp right now to lock in your order at ${prodPrice} before prices reset.`,
                    headline: `Limited Stock · Order Today`,
                    cta: "Book Now on WhatsApp",
                    targeting: `Instagram & Facebook Page Visitors (Last 30 Days) + Local ${city} Audience`,
                    googleKeywords: [`${prodName} offer today`, `${prodName} discount ${city}`],
                },
            ],
            budgetSplit: `65% Meta Click-to-WhatsApp Reels/Carousel (${ctx.budget}) · 35% Local Retargeting & Google Search`,
        };
    }

    if (mode === "replies") {
        return {
            summary: `3 ${ctx.tone} reply options tailored for ${ctx.channel}.`,
            replies: [
                {
                    label: "Warm & Fast Reply",
                    text: `Hi! Thank you so much for reaching out to ${biz}. Yes, ${prodName} is available (${prodPrice}). Would you like me to share full details or reserve one for you today?`,
                },
                {
                    label: "Sales Closer (WhatsApp Handoff)",
                    text: `Hello! Great choice — ${prodName} is one of our best-sellers right now at ${prodPrice}. Drop your WhatsApp number or tap our bio link and we will share live photos, exact delivery timing, and a quick quote right away!`,
                },
                {
                    label: "Professional & Trust-Building",
                    text: `Thank you for your message! At ${biz}, we make sure every customer gets genuine quality and clear pricing. Please let us know your requirement or preferred time, and our team will assist you immediately.`,
                },
            ],
            nextStepTip: "Reply within 5 minutes and end with a simple yes/no question to double your conversion rate.",
        };
    }

    if (mode === "offer") {
        const cleanPhone = String(ctx.whatsappNumber || "").replace(/\D/g, "");
        const prefill = `Hi ${biz}, I saw your ${prodName} offer (${ctx.discountNote || prodPrice}) and would like to order!`;
        const waLink = cleanPhone
            ? `https://wa.me/${cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone}?text=${encodeURIComponent(prefill)}`
            : `https://wa.me/?text=${encodeURIComponent(prefill)}`;

        return {
            summary: `Ready-to-share WhatsApp broadcast & Story pitch for ${prodName}.`,
            whatsappBroadcast: `*Special Update from ${biz}!*\n\n${prodName} is now available${ctx.discountNote ? ` — ${ctx.discountNote}` : ` at ${prodPrice}`}.\n\n- Genuine quality & fast support\n- Easy pickup or quick delivery\n\nReply *YES* or tap below to order directly:\n${waLink}`,
            storyText: `NEW IN STOCK ✨\n${prodName}\n${ctx.discountNote || prodPrice}\nTap link or DM "ORDER" now!`,
            waLink,
        };
    }

    // brain fallback
    const topItems = ctx.catalog.slice(0, 3);
    return {
        summary: `Based on your ${ctx.catalog.length} catalog item(s) at ${biz}, here is your highest-impact growth plan.`,
        actionCards: [
            {
                title: `Spotlight ${topItems[0]?.name || "Your Best-Seller"} with a 15-sec Reel`,
                channel: "Instagram & Facebook Reels",
                whyItWorks: "Short product Reels with clear pricing drive 3x higher local discovery than static posts.",
                readyCopy: `Fresh stock alert at ${biz}! Meet ${topItems[0]?.name || "our top pick"} — ${topItems[0]?.price ? formatINR(topItems[0].price) : "great value"} with fast local support. DM "INFO" to book yours today!`,
                impact: "High organic reach",
            },
            {
                title: "Launch a Local Click-to-WhatsApp Promo",
                channel: "Meta Ads + WhatsApp",
                whyItWorks: "Indian local buyers convert fastest on WhatsApp where they can ask 1 quick question and confirm.",
                readyCopy: `Hi! Want live photos and pricing for ${topItems.map((p) => p.name).join(", ") || "our latest catalog"}? Message ${biz} directly on WhatsApp for instant quotes.`,
                impact: "Direct daily leads",
            },
            {
                title: "Re-engage Past Buyers with a Weekend Broadcast",
                channel: "WhatsApp Broadcast",
                whyItWorks: "Existing customers already trust your shop — a crisp weekend reminder generates zero-ad-cost repeat orders.",
                readyCopy: `Hello from ${biz}! We just restocked our customer favorites this week. Reply to get our latest price sheet & weekend offer!`,
                impact: "Zero-cost repeat sales",
            },
        ],
    };
}

export async function POST(request) {
    const { user, token, error: authError } = await getAuthenticatedUser(request);
    if (authError || !user) {
        return NextResponse.json({ error: authError || "Not authenticated." }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const mode = cleanStr(body.mode || "ads", 32).toLowerCase();
    if (!["ads", "replies", "brain", "offer"].includes(mode)) {
        return NextResponse.json({ error: "Unsupported AI teammate mode." }, { status: 400 });
    }

    const supabase = createSupabaseUserClient(token);
    const businessName = (await loadBusinessSeoName(supabase, user.id)) || "My Business";

    // Load user's live products from Supabase so AI knows their real catalog
    let catalog = [];
    try {
        const { data: rows } = await supabase
            .from("products")
            .select("id, name, title, price, category, status, description, stock")
            .or(`user_id.eq.${user.id},client_id.eq.${user.id}`)
            .order("created_at", { ascending: false })
            .limit(35);

        catalog = (rows || []).map((row) => ({
            id: row.id,
            name: row.name || row.title || "Product",
            price: Number(row.price || 0),
            category: row.category || "General",
            status: row.status || "in_stock",
            description: cleanStr(row.description || "", 140),
        }));
    } catch {
        catalog = [];
    }

    const productId = cleanStr(body.productId || "", 80);
    const selectedProduct = catalog.find((p) => String(p.id) === productId) || null;

    const ctx = {
        businessName,
        catalog,
        selectedProduct,
        offerText: cleanStr(body.offerText || "", 260),
        goal: cleanStr(body.goal || "WhatsApp Leads", 80),
        budget: cleanStr(body.budget || "₹500/day", 60),
        city: cleanStr(body.city || "Local City", 80),
        language: cleanStr(body.language || "English", 40),
        customerMessage: cleanStr(body.customerMessage || "", 800),
        channel: cleanStr(body.channel || "Instagram DM", 60),
        tone: cleanStr(body.tone || "Warm & Helpful", 60),
        question: cleanStr(body.question || "", 500),
        discountNote: cleanStr(body.discountNote || "", 180),
        whatsappNumber: cleanStr(body.whatsappNumber || "", 30),
    };

    let systemPrompt = "";
    let userPrompt = "";

    if (mode === "ads") {
        systemPrompt = `You are ORVA's Magic Ads Studio strategist for Indian & global SMBs, showrooms, boutiques, travel agencies, and service businesses. Return STRICT JSON only with keys:
{
  "summary": "1 concise sentence",
  "budgetSplit": "recommended daily split between Meta & Google",
  "angles": [
    {
      "title": "short angle title",
      "hook": "scroll-stopping opening line",
      "primaryCopy": "2-4 sentence ad copy in requested language, natural and conversion-focused",
      "headline": "punchy short ad headline (max 45 chars)",
      "cta": "button CTA text",
      "targeting": "specific local radius, age, and interest targeting",
      "googleKeywords": ["keyword 1", "keyword 2", "keyword 3"]
    }
  ]
}
Never mention SEO jargon. Generate exactly 3 distinct, high-converting angles.`;

        userPrompt = `Business: ${ctx.businessName}
Product/Offer: ${selectedProduct ? `${selectedProduct.name} (${formatINR(selectedProduct.price)}, ${selectedProduct.category}) — ${selectedProduct.description}` : ctx.offerText || "Best-selling store products"}
Campaign Goal: ${ctx.goal}
Daily Budget: ${ctx.budget}
Target City/Area: ${ctx.city}
Language: ${ctx.language}`;
    } else if (mode === "replies") {
        systemPrompt = `You are ORVA's 24/7 Social & Review Responder. Draft polite, authentic, sales-converting replies for a business owner to approve and send. Return STRICT JSON only:
{
  "summary": "1 concise sentence",
  "nextStepTip": "1 practical conversion tip",
  "replies": [
    { "label": "short style label", "text": "ready-to-send reply" }
  ]
}
Provide exactly 3 replies with distinct lengths/approaches.`;

        userPrompt = `Business: ${ctx.businessName}
Channel: ${ctx.channel}
Tone: ${ctx.tone}
Language: ${ctx.language}
Related Product: ${selectedProduct ? `${selectedProduct.name} (${formatINR(selectedProduct.price)})` : "None selected"}
Customer Message / Review: "${ctx.customerMessage || "Hi, what is the price and is this available today?"}"`;
    } else if (mode === "offer") {
        const cleanPhone = ctx.whatsappNumber.replace(/\D/g, "");
        const baseWa = cleanPhone
            ? `https://wa.me/${cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone}`
            : "https://wa.me/";

        systemPrompt = `You are ORVA's WhatsApp & Offer Pitch Copywriter. Return STRICT JSON only:
{
  "summary": "1 short sentence",
  "whatsappBroadcast": "formatted WhatsApp message with clean line breaks and *bold* highlights, ending with the provided waLink",
  "storyText": "punchy 3-4 line Instagram/WhatsApp Story text",
  "waLink": "the exact wa.me link with URL-encoded order message"
}`;

        userPrompt = `Business: ${ctx.businessName}
Product/Offer: ${selectedProduct ? `${selectedProduct.name} (${formatINR(selectedProduct.price)})` : ctx.offerText || "Special store offer"}
Discount / Offer Highlight: ${ctx.discountNote || "Limited stock offer"}
Language: ${ctx.language}
Base WhatsApp Link: ${baseWa}`;
    } else {
        const catalogSummary = catalog.length
            ? catalog
                  .slice(0, 15)
                  .map((p) => `- ${p.name} (${formatINR(p.price)}, ${p.category}, ${p.status})`)
                  .join("\n")
            : "No products uploaded yet — give general practical shop growth ideas.";

        systemPrompt = `You are ORVA Marketing Brain — an intelligent AI growth teammate that analyzes a business owner's live product catalog and produces concrete, ready-to-execute marketing actions they can approve immediately. Return STRICT JSON only:
{
  "summary": "2-sentence tailored strategic answer",
  "actionCards": [
    {
      "title": "concrete action title",
      "channel": "e.g. Instagram Reels / WhatsApp / Meta Ads / Facebook",
      "whyItWorks": "1 concise sentence explaining the business impact",
      "readyCopy": "actual ready-to-use caption, script hook, or WhatsApp message",
      "impact": "short 2-4 word impact badge"
    }
  ]
}
Generate 3 high-impact action cards. Never mention SEO jargon.`;

        userPrompt = `Business: ${ctx.businessName}
Language: ${ctx.language}
Live Catalog (${catalog.length} items):
${catalogSummary}

Owner's Question: "${ctx.question || "What should I promote this week to bring more customers and orders?"}"`;
    }

    const aiJson = await callOpenAiJson(systemPrompt, userPrompt);
    const result = aiJson || buildFallbackResult(mode, ctx);

    return NextResponse.json({
        ok: true,
        mode,
        aiPowered: Boolean(aiJson),
        businessName,
        catalogCount: catalog.length,
        result,
    });
}
