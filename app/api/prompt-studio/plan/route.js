import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "../../../lib/supabaseServer";
import { getPromptStudioUsage } from "../../../lib/promptStudioCredits";

export const runtime = "nodejs";

function extractJson(text = "") {
    const cleaned = String(text || "").trim().replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
        return JSON.parse(cleaned.slice(start, end + 1));
    }
    return JSON.parse(cleaned);
}

export async function POST(request) {
    const { user, error: authError } = await getAuthenticatedUser(request);
    if (authError || !user) {
        return NextResponse.json({ error: authError || "Not authenticated." }, { status: 401 });
    }

    const usage = await getPromptStudioUsage(user.id, user);
    if (!usage.accessGranted) {
        return NextResponse.json(
            { error: "Your 7-day ORVA free trial has ended. Please contact ORVA Admin to activate your account." },
            { status: 402 }
        );
    }
    if (!usage.unlimited && usage.remainingCredits < 1) {
        return NextResponse.json(
            {
                error: usage.isTrial
                    ? "Your 7-day trial AI Prompt Studio limit (1 Flyer + 1 Video) has been used. Contact ORVA Admin to upgrade your plan!"
                    : "You have used all AI Prompt Studio credits for this month. Contact ORVA Admin to add a credit top-up pack (₹499 for 30 credits).",
            },
            { status: 402 }
        );
    }

    const body = await request.json().catch(() => ({}));
    const prompt = String(body.prompt || "").trim();
    const businessInfo = body.businessInfo || {};

    if (!prompt || prompt.length < 4) {
        return NextResponse.json({ error: "Please share a short idea or service prompt first." }, { status: 400 });
    }

    if (!process.env.OPENAI_API_KEY) {
        return NextResponse.json({ error: "OPENAI_API_KEY is missing on the server." }, { status: 503 });
    }

    const systemPrompt = `You are ORVA's friendly AI Creative Director for content creators, influencers, educators, coaches, boutiques, clinics, agencies, and local businesses in India & globally.
The user gave a brief rough idea. Understand whether they are a Content Creator (educational reel, tips, storytelling, myth-buster, personal brand) OR a Business/Service/Shop, and return STRICT JSON ONLY (no markdown, no explanation) with this exact schema:
{
  "assistantReply": "Warm 1-2 sentence confirmation showing you understood their topic/idea and asking them to confirm preferences below.",
  "businessType": "Short 2-4 word detected niche (e.g. Tech Content Creator, Fashion Boutique, Fitness Coach)",
  "suggestedHeadline": "Punchy 3-6 word viral hook or flyer headline",
  "suggestedOffer": "For creators: punchy 3-5 word viral hook/series tagline (e.g. SAVE THIS FOR LATER). For businesses: punchy 3-5 word offer hook.",
  "pamphletPreviewSummary": "1 sentence describing the infographic / poster / flyer layout you will create",
  "reelScenesOutline": [
    "Scene 1 (Scroll-Stopping Hook): ...",
    "Scene 2 (Relatable Problem / Myth): ...",
    "Scene 3 (Core Insight / Solution): ...",
    "Scene 4 (3 Actionable Steps / Takeaways): ...",
    "Scene 5 (Follow / Save / DM Call to Action): ..."
  ],
  "followUpQuestions": [
    {
      "id": "goal",
      "question": "Short niche-specific question (e.g. What tone or main takeaway should this Reel/Post focus on?)",
      "options": ["Option 1", "Option 2", "Option 3", "Option 4"]
    },
    {
      "id": "audience",
      "question": "Short second question (e.g. Who is your target audience?)",
      "options": ["Option 1", "Option 2", "Option 3"]
    }
  ]
}
Keep everything concise, practical, non-technical, and tailored directly to the user's prompt.`;

    const userMsg = [
        `User idea: ${prompt}`,
        businessInfo.shopName ? `Saved Business Name: ${businessInfo.shopName}` : "",
        businessInfo.city ? `City: ${businessInfo.city}` : "",
        businessInfo.category ? `Category: ${businessInfo.category}` : "",
    ].filter(Boolean).join("\n");

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            model: "gpt-4o-mini",
            temperature: 0.7,
            response_format: { type: "json_object" },
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: userMsg },
            ],
        }),
    });

    if (!res.ok) {
        const errText = await res.text().catch(() => "");
        return NextResponse.json({ error: `AI planning failed (${res.status}). ${errText.slice(0, 160)}` }, { status: 500 });
    }

    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content || "{}";

    try {
        const plan = extractJson(content);
        return NextResponse.json({ ok: true, plan });
    } catch {
        return NextResponse.json({ error: "Could not parse AI creative plan. Please try again." }, { status: 500 });
    }
}
