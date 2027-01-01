import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "../../../lib/supabaseServer";
import { creditCostForOutput, deductPromptStudioCredits } from "../../../lib/promptStudioCredits";

export const runtime = "nodejs";
export const maxDuration = 120;

function extractJson(text = "") {
    const cleaned = String(text || "").trim().replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
        return JSON.parse(cleaned.slice(start, end + 1));
    }
    return JSON.parse(cleaned);
}

async function generateSceneArt(prompt, visualStyle = "avatar") {
    const stylePrefix = visualStyle === "avatar"
        ? "Warm expressive Pixar-3D style friendly Indian AI avatar presenter / character illustration in a bright, clean, modern commercial setting, appealing lighting, vivid colors, welcoming smile, strictly NO text, NO words, NO letters, NO numbers, NO watermarks anywhere: "
        : "Clean flat 2D modern commercial vector illustration, vibrant editorial colors, crisp shapes on a pure clean solid white background, strictly NO text, NO words, NO letters, NO numbers, NO watermarks anywhere: ";

    const res = await fetch("https://api.openai.com/v1/images/generations", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            model: "gpt-image-2",
            size: "1024x1024",
            quality: "low",
            prompt: `${stylePrefix}${prompt}`,
        }),
    });

    if (!res.ok) {
        return "";
    }

    const data = await res.json().catch(() => ({}));
    const item = data?.data?.[0];
    if (item?.b64_json) {
        return `data:image/png;base64,${item.b64_json}`;
    }
    if (item?.url) {
        try {
            const imgRes = await fetch(item.url);
            const buf = Buffer.from(await imgRes.arrayBuffer());
            return `data:image/png;base64,${buf.toString("base64")}`;
        } catch {
            return "";
        }
    }
    return "";
}

const ALLOWED_VOICES = new Set(["elizabeth", "shimmer", "sage", "nova", "alloy", "echo", "onyx"]);

async function generateElevenLabsVoice(text) {
    const apiKey = process.env.ELEVENLABS_API_KEY;
    if (!apiKey) return "";
    // Default ElevenLabs calm female Elizabeth / Rachel-style voice ID (overrideable via env)
    const voiceId = process.env.ELEVENLABS_ELIZABETH_VOICE_ID || "21m00Tcm4TlvDq8ikWAM";
    try {
        const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
            method: "POST",
            headers: {
                "xi-api-key": apiKey,
                "Content-Type": "application/json",
                Accept: "audio/mpeg",
            },
            body: JSON.stringify({
                text,
                model_id: "eleven_multilingual_v2",
                voice_settings: {
                    stability: 0.65,
                    similarity_boost: 0.78,
                    style: 0.25,
                    use_speaker_boost: true,
                },
            }),
        });
        if (!res.ok) return "";
        const buf = Buffer.from(await res.arrayBuffer());
        return `data:audio/mpeg;base64,${buf.toString("base64")}`;
    } catch {
        return "";
    }
}

async function generateSceneVoiceover(text, language = "Hinglish", voice = "elizabeth") {
    const clean = String(text || "").trim();
    if (!clean) return "";
    const requested = ALLOWED_VOICES.has(String(voice || "").toLowerCase()) ? String(voice).toLowerCase() : "elizabeth";

    // If Elizabeth is chosen and ELEVENLABS_API_KEY is configured, use ElevenLabs directly!
    if (requested === "elizabeth" && process.env.ELEVENLABS_API_KEY) {
        const elevenAudio = await generateElevenLabsVoice(clean);
        if (elevenAudio) return elevenAudio;
    }

    // Ultra-calm velvety female fallback ("shimmer") for Elizabeth when using OpenAI TTS
    const openaiVoice = requested === "elizabeth" ? "shimmer" : requested;

    const instructions =
        language === "Hindi"
            ? "Voice: calm, soft, velvety, pleasant female presenter like Elizabeth. Tone: warm, gentle, reassuring, natural Indian Hindi. Pace: relaxed, smooth, clear, never harsh or rushed."
            : language === "Hinglish"
                ? "Voice: calm, soft, velvety, pleasant female presenter like Elizabeth. Tone: warm, friendly, soothing Indian Hinglish (natural mix of Hindi and English). Pace: relaxed, unhurried, crystal-clear, enjoyable to listen to."
                : "Voice: calm, soft, velvety, refined female presenter like Elizabeth. Tone: warm, poised, trustworthy, gentle smile in voice. Pace: smooth, relaxed, crystal-clear.";

    const res = await fetch("https://api.openai.com/v1/audio/speech", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            model: "gpt-4o-mini-tts",
            voice: openaiVoice,
            input: clean,
            instructions,
            response_format: "mp3",
        }),
    });

    if (!res.ok) return "";
    const buf = Buffer.from(await res.arrayBuffer());
    return `data:audio/mpeg;base64,${buf.toString("base64")}`;
}

export async function POST(request) {
    const { user, error: authError } = await getAuthenticatedUser(request);
    if (authError || !user) {
        return NextResponse.json({ error: authError || "Not authenticated." }, { status: 401 });
    }

    if (!process.env.OPENAI_API_KEY) {
        return NextResponse.json({ error: "OPENAI_API_KEY is missing on the server." }, { status: 503 });
    }

    const body = await request.json().catch(() => ({}));
    const prompt = String(body.prompt || "").trim();
    const outputType = ["both", "pamphlet", "reel"].includes(body.outputType) ? body.outputType : "both";
    const language = ["English", "Hinglish", "Hindi"].includes(body.language) ? body.language : "Hinglish";
    const voice = ALLOWED_VOICES.has(String(body.voice || "").toLowerCase()) ? String(body.voice).toLowerCase() : "elizabeth";
    const visualStyle = body.visualStyle === "motion" ? "motion" : "avatar";
    const theme = String(body.theme || "vibrant_green");
    const offer = String(body.offer || "").trim();
    const answers = body.answers || {};
    const businessInfo = body.businessInfo || {};
    const includeVoiceover = body.includeVoiceover !== false;

    if (!prompt) {
        return NextResponse.json({ error: "Prompt is required." }, { status: 400 });
    }

    const creditCost = creditCostForOutput(outputType);
    const creditCheck = await deductPromptStudioCredits(user.id, creditCost, user);
    if (!creditCheck.ok) {
        const { rawMeta, ...safeUsage } = creditCheck.usage || {};
        return NextResponse.json(
            { error: creditCheck.error || "Not enough AI Studio credits.", usage: safeUsage },
            { status: creditCheck.status || 402 }
        );
    }

    const needPamphlet = outputType === "both" || outputType === "pamphlet";
    const needReel = outputType === "both" || outputType === "reel";

    const systemPrompt = `You are ORVA's expert Marketing & Creator Content Engine. Generate STRICT JSON ONLY (no markdown) for a professional Infographic/Poster/Pamphlet AND/OR a 5-scene viral 2D Motion-Graphics Explainer Reel.

Audience & Visual Style awareness:
- The user may speak casually in Hindi, Hinglish, Urdu, Telugu, or English (e.g., "meri chicken ki shop hai mujhe video banakar do ai ki"). Understand their exact shop/service/creator niche immediately and generate a complete, high-converting marketing campaign even from 1 casual sentence!
- If the prompt is from a Content Creator, Influencer, Educator, or Storyteller: write viral, value-packed educational/storytelling content — make the poster a clean saveable Cheat-Sheet / Infographic and make Scene 5's CTA "Follow & Save for More" (or "DM for Collabs").
- If the prompt is from a Shop, Food/Chicken Store, Boutique, Coach, Clinic, Salon, or Local Business: write high-converting marketing copy highlighting fresh quality, trust, offers, and easy WhatsApp/store orders.
- Visual Style requested is "${visualStyle}":
  - If "avatar": write every illustrationPrompt as a warm Pixar-3D style friendly AI Avatar character scene specific to this business (e.g., friendly smiling chicken shop owner in a clean apron presenting fresh hygienic cuts, happy family enjoying delicious meal, smiling shopkeeper welcoming customers, etc. — strictly NO text in artwork!).
  - If "motion": write clean flat 2D commercial vector illustrations (strictly NO text in artwork!).

Language rules:
- If language is "English": clear, punchy Indian/global commercial English.
- If language is "Hinglish": crisp English on-screen headlines & bullets (easy to read on posters/reels) + natural conversational Hinglish narration & subtitles (Roman script Hindi + English, e.g. "Kya aap bhi roz try karke thak gaye hain?").
- If language is "Hindi": clean Hindi (Devanagari) narration & subtitles, crisp short headlines.

Return STRICT JSON with this schema:
{
  "pamphlet": {
    "topHeadline": "2-4 BOLD UPPERCASE WORDS (e.g. LOSE WEIGHT)",
    "accentHeadline": "3-5 BOLD WORDS (e.g. LOOK GREAT · FEEL YOUNG)",
    "subheadline": "Short inspiring tagline (6-10 words)",
    "statLeft": "Short attention-grabbing problem fact (6-10 words)",
    "statRight": "Short attractive promise (6-10 words)",
    "offerBanner": "BOLD OFFER LINE (e.g. GET RESULTS IN 10 DAYS)",
    "leftTitle": "Our Services",
    "leftBullets": ["Item 1", "Item 2", "Item 3", "Item 4", "Item 5"],
    "rightTitle": "Key Benefits",
    "rightBullets": ["Benefit 1", "Benefit 2", "Benefit 3", "Benefit 4", "Benefit 5"],
    "illustrationPrompts": [
      "Clean flat vector scene 1 depicting the service/lifestyle (NO TEXT)",
      "Clean flat vector scene 2 depicting transformation or happy customer (NO TEXT)"
    ]
  },
  "reel": {
    "title": "Short title for Reels library",
    "scenes": [
      {
        "sceneNum": 1,
        "role": "hook",
        "headlinePrefix": "1-3 words",
        "headlineAccent": "1 BOLD ACCENT WORD",
        "watermark": "ONE BIG WORD",
        "subtitle": "Short punchy subtitle shown at bottom (8-14 words)",
        "narration": "1 crisp spoken sentence (10-16 words, ~4 seconds) in chosen language",
        "illustrationPrompt": "Clean 2D flat vector explainer graphic showing the problem/hook (NO TEXT)"
      },
      {
        "sceneNum": 2,
        "role": "insight",
        "headlinePrefix": "1-3 words",
        "headlineAccent": "1 BOLD ACCENT WORD",
        "watermark": "FACT",
        "subtitle": "Short punchy subtitle (8-14 words)",
        "narration": "1 crisp spoken sentence explaining why it happens (~4 seconds)",
        "illustrationPrompt": "Clean 2D flat vector diagram/character explaining the cause (NO TEXT)"
      },
      {
        "sceneNum": 3,
        "role": "solution",
        "headlinePrefix": "1-3 words",
        "headlineAccent": "1 BOLD ACCENT WORD",
        "watermark": "SMART",
        "subtitle": "Short punchy subtitle (8-14 words)",
        "narration": "1 crisp spoken sentence introducing the smart solution (~4 seconds)",
        "illustrationPrompt": "Clean 2D flat vector graphic showing the solution in action (NO TEXT)"
      },
      {
        "sceneNum": 4,
        "role": "steps",
        "headlinePrefix": "Do this",
        "headlineAccent": "TODAY",
        "watermark": "STEP",
        "checklist": ["SHORT STEP 1 (3-5 words)", "SHORT STEP 2 (3-5 words)", "SHORT STEP 3 (3-5 words)"],
        "subtitle": "Short punchy subtitle summarizing the 3 steps",
        "narration": "1 crisp spoken sentence walking through the 3 steps (~5 seconds)",
        "illustrationPrompt": ""
      },
      {
        "sceneNum": 5,
        "role": "cta",
        "headlinePrefix": "Start your",
        "headlineAccent": "JOURNEY",
        "watermark": "NOW",
        "ctaBadge": "DM / WhatsApp Today",
        "subtitle": "Short inviting CTA sentence mentioning the client's business (NEVER say ORVA)",
        "narration": "1 calm, inviting spoken call-to-action mentioning the client's Business Name (never ORVA Software) and inviting viewers to DM or WhatsApp today (~4 seconds)",
        "illustrationPrompt": "Clean 2D flat vector celebrating happy confident result with glowing stars (NO TEXT)"
      }
    ]
  },
  "socialCaption": "Complete SEO-optimized Instagram & Facebook caption promoting ONLY the client's business with 7 targeted hashtags and a clear DM/WhatsApp CTA."
}
Keep every bullet concise (2-5 words) so nothing overflows on the pamphlet or mobile screen! NEVER promote ORVA Software in the narration, CTA, or caption — promote ONLY the client's business!`;

    const userContext = [
        `Idea / Prompt: ${prompt}`,
        `Requested Output: ${outputType}`,
        `Language: ${language}`,
        `Theme: ${theme}`,
        offer ? `Special Offer / Hook: ${offer}` : "",
        Object.keys(answers).length ? `User Clarification Answers: ${JSON.stringify(answers)}` : "",
        businessInfo.shopName ? `Client Business Name: ${businessInfo.shopName}` : "",
        businessInfo.contactName ? `Owner / Coach Name: ${businessInfo.contactName}` : "",
        businessInfo.whatsapp || businessInfo.phone ? `Client Phone / WhatsApp: ${businessInfo.whatsapp || businessInfo.phone}` : "",
        businessInfo.website ? `Client Website: ${businessInfo.website}` : "",
        businessInfo.address || businessInfo.city ? `Client Location: ${[businessInfo.address, businessInfo.city].filter(Boolean).join(", ")}` : "",
    ].filter(Boolean).join("\n");

    const scriptRes = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            model: "gpt-4o-mini",
            temperature: 0.72,
            response_format: { type: "json_object" },
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: userContext },
            ],
        }),
    });

    if (!scriptRes.ok) {
        const errText = await scriptRes.text().catch(() => "");
        return NextResponse.json({ error: `Could not generate creative copy (${scriptRes.status}). ${errText.slice(0, 140)}` }, { status: 500 });
    }

    const scriptData = await scriptRes.json();
    let creative;
    try {
        creative = extractJson(scriptData?.choices?.[0]?.message?.content || "{}");
    } catch {
        return NextResponse.json({ error: "Could not parse generated creative structure." }, { status: 500 });
    }

    // Generate illustrations & voiceovers in parallel for maximum speed!
    const tasks = [];

    const pamphletImages = [];
    if (needPamphlet && creative?.pamphlet) {
        const prompts = Array.isArray(creative.pamphlet.illustrationPrompts)
            ? creative.pamphlet.illustrationPrompts.slice(0, 2)
            : [`Friendly 3D character and product scene representing ${prompt}`];
        prompts.forEach((p, idx) => {
            tasks.push(
                generateSceneArt(p, visualStyle).then((url) => {
                    pamphletImages[idx] = url;
                })
            );
        });
    }

    const reelScenes = Array.isArray(creative?.reel?.scenes) ? creative.reel.scenes.slice(0, 5) : [];
    const reelSceneImages = [];
    const reelSceneAudios = [];

    if (needReel && reelScenes.length) {
        reelScenes.forEach((sc, idx) => {
            if (sc.illustrationPrompt && sc.role !== "steps") {
                tasks.push(
                    generateSceneArt(sc.illustrationPrompt, visualStyle).then((url) => {
                        reelSceneImages[idx] = url;
                    })
                );
            } else {
                reelSceneImages[idx] = "";
            }

            if (includeVoiceover && sc.narration) {
                tasks.push(
                    generateSceneVoiceover(sc.narration, language, voice).then((audioUrl) => {
                        reelSceneAudios[idx] = audioUrl;
                    })
                );
            } else {
                reelSceneAudios[idx] = "";
            }
        });
    }

    await Promise.all(tasks);

    const enrichedPamphlet = needPamphlet && creative?.pamphlet
        ? {
            ...creative.pamphlet,
            images: pamphletImages.filter(Boolean),
        }
        : null;

    const enrichedReel = needReel && reelScenes.length
        ? {
            ...creative.reel,
            scenes: reelScenes.map((sc, idx) => ({
                ...sc,
                imageUrl: reelSceneImages[idx] || "",
                audioUrl: reelSceneAudios[idx] || "",
            })),
        }
        : null;

    const { rawMeta: _ignoredMeta, ...publicUsage } = creditCheck.usage || {};
    return NextResponse.json({
        ok: true,
        outputType,
        language,
        theme,
        pamphlet: enrichedPamphlet,
        reel: enrichedReel,
        socialCaption: creative.socialCaption || "",
        creditsUsed: creditCost,
        usage: publicUsage,
    });
}
