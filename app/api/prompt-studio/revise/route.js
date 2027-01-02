import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "../../../lib/supabaseServer";
import { deductPromptStudioCredits, getPromptStudioUsage } from "../../../lib/promptStudioCredits";

export const runtime = "nodejs";
export const maxDuration = 120;

const ALLOWED_THEMES = new Set(["vibrant_green", "royal_blue", "warm_gold", "clean_minimal"]);
const ALLOWED_LAYOUTS = new Set(["magazine_hero", "bold_split", "modern_cards", "luxury_dark", "classic_ribbon"]);
const ALLOWED_VOICES = new Set(["elizabeth", "shimmer", "sage", "nova", "alloy", "echo", "onyx"]);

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
        ? "Warm expressive Pixar-3D style friendly Indian AI avatar presenter / character illustration in a bright, clean, modern commercial setting, distinct fresh character look, appealing lighting, vivid colors, strictly NO text, NO words, NO letters, NO numbers, NO watermarks anywhere: "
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
    if (!res.ok) return "";
    const data = await res.json().catch(() => ({}));
    const item = data?.data?.[0];
    if (item?.b64_json) return `data:image/png;base64,${item.b64_json}`;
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

async function generateElevenLabsVoice(text) {
    const apiKey = process.env.ELEVENLABS_API_KEY;
    if (!apiKey) return "";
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
                voice_settings: { stability: 0.65, similarity_boost: 0.78, style: 0.25, use_speaker_boost: true },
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

    if (requested === "elizabeth" && process.env.ELEVENLABS_API_KEY) {
        const eleven = await generateElevenLabsVoice(clean);
        if (eleven) return eleven;
    }

    const openaiVoice = requested === "elizabeth" ? "shimmer" : requested;
    const instructions =
        language === "Hindi"
            ? "Voice: calm, soft, velvety, pleasant female presenter like Elizabeth. Tone: warm, gentle, natural Indian Hindi. Pace: relaxed, clear."
            : language === "Hinglish"
                ? "Voice: calm, soft, velvety, pleasant presenter. Tone: warm, friendly, soothing Indian Hinglish. Pace: relaxed, unhurried, crystal-clear."
                : "Voice: calm, soft, velvety, refined presenter. Tone: warm, poised, trustworthy. Pace: smooth, relaxed, crystal-clear.";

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

    const usageCheck = await getPromptStudioUsage(user.id, user);
    if (!usageCheck.accessGranted) {
        return NextResponse.json(
            { error: "Your 7-day ORVA free trial has ended. Please contact ORVA Admin to activate your plan." },
            { status: 402 }
        );
    }

    const body = await request.json().catch(() => ({}));
    const instruction = String(body.instruction || "").trim();
    if (!instruction || instruction.length < 2) {
        return NextResponse.json({ error: "Tell ORVA what you want to change (by voice or text)." }, { status: 400 });
    }

    const currentPamphlet = body.pamphlet || null;
    const currentReel = body.reel || null;
    const currentTheme = String(body.theme || "vibrant_green");
    const currentLayout = String(body.layout || "magazine_hero");
    const currentVoice = String(body.voice || "elizabeth");
    const currentVisualStyle = body.visualStyle === "motion" ? "motion" : "avatar";
    const language = ["English", "Hinglish", "Hindi"].includes(body.language) ? body.language : "Hinglish";
    const includeVoiceover = body.includeVoiceover !== false;

    // Strip heavy base64 image/audio payloads before sending current structure to GPT
    const slimPamphlet = currentPamphlet
        ? {
            topHeadline: currentPamphlet.topHeadline,
            accentHeadline: currentPamphlet.accentHeadline,
            subheadline: currentPamphlet.subheadline,
            statLeft: currentPamphlet.statLeft,
            statRight: currentPamphlet.statRight,
            offerBanner: currentPamphlet.offerBanner,
            leftTitle: currentPamphlet.leftTitle,
            leftBullets: currentPamphlet.leftBullets,
            rightTitle: currentPamphlet.rightTitle,
            rightBullets: currentPamphlet.rightBullets,
            illustrationPrompts: currentPamphlet.illustrationPrompts || [],
        }
        : null;

    const slimReel = currentReel
        ? {
            title: currentReel.title,
            scenes: (currentReel.scenes || []).map((s, idx) => ({
                index: idx,
                sceneNum: s.sceneNum || idx + 1,
                role: s.role,
                headlinePrefix: s.headlinePrefix,
                headlineAccent: s.headlineAccent,
                watermark: s.watermark,
                checklist: s.checklist,
                ctaBadge: s.ctaBadge,
                subtitle: s.subtitle,
                narration: s.narration,
                illustrationPrompt: s.illustrationPrompt || "",
            })),
        }
        : null;

    const systemPrompt = `You are ORVA's AI Video & Poster Revision Editor.
The user already generated a Poster and/or 5-Scene Animated Video and now spoke or typed an edit instruction in Hindi, Hinglish, Urdu, or English (for example: "is video me avatar badaldo", "look and feel change kardo", "female avatar lagao", "background royal blue kardo", "offer banner hata do", "male voice lagado", "scene 1 ka text chhota kardo").

Apply ONLY the requested changes cleanly and return STRICT JSON ONLY:
{
  "assistantSummary": "Short 1-sentence confirmation of exactly what you changed",
  "updatedTheme": "vibrant_green | royal_blue | warm_gold | clean_minimal",
  "updatedLayout": "magazine_hero | bold_split | modern_cards | luxury_dark | classic_ribbon",
  "updatedVoice": "elizabeth | sage | nova | echo | onyx",
  "updatedVisualStyle": "avatar | motion",
  "regeneratePamphletImages": [0, 1],
  "regenerateReelSceneIndices": [0, 1, 2, 4],
  "regenerateAudioSceneIndices": [],
  "pamphlet": { ...full updated pamphlet object with updated illustrationPrompts if visual changed, or null if input pamphlet was null... },
  "reel": { ...full updated reel object preserving all scenes with updated text/illustrationPrompt/narration, or null if input reel was null... },
  "socialCaption": "Updated caption if needed, or empty string to keep existing"
}

CRITICAL RULES:
- If the user says "avatar badaldo" / "change avatar" / "different character" / "ladki ka avatar" / "male avatar": write BRAND-NEW, noticeably different Pixar-3D character descriptions in illustrationPrompt for every visual scene (e.g. switch gender, outfit, pose, camera angle, or setting!) and list all non-steps scene indices (e.g. [0, 1, 2, 4]) in "regenerateReelSceneIndices" (and [0] in "regeneratePamphletImages" if pamphlet exists).
- If the user asks to change look & feel / style / color / template: pick a DIFFERENT "updatedTheme" AND a DIFFERENT "updatedLayout" from the current ones! Keep "regenerateReelSceneIndices": [] unless they also asked to change visuals/avatar.
- If the user asks to remove something (e.g. "offer banner hata do" or "subtitle hata do"): set that field to ""!
- If the user asks to change voice (e.g. male voice → "echo" or "onyx"; calm female → "elizabeth"): update "updatedVoice" and set "regenerateAudioSceneIndices" to all scene indices [0, 1, 2, 3, 4].
- If any scene's narration text changed: include that scene index in "regenerateAudioSceneIndices".
- NEVER promote ORVA Software in headlines, narrations, or CTAs — keep it 100% focused on the client's business/creator prompt!`;

    const planRes = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            model: "gpt-4o-mini",
            temperature: 0.65,
            response_format: { type: "json_object" },
            messages: [
                { role: "system", content: systemPrompt },
                {
                    role: "user",
                    content: JSON.stringify({
                        userEditInstruction: instruction,
                        currentTheme,
                        currentLayout,
                        currentVoice,
                        currentVisualStyle,
                        language,
                        currentPamphlet: slimPamphlet,
                        currentReel: slimReel,
                    }),
                },
            ],
        }),
    });

    if (!planRes.ok) {
        return NextResponse.json({ error: "Could not understand the edit request. Please try again." }, { status: 500 });
    }

    const planData = await planRes.json();
    let patch;
    try {
        patch = extractJson(planData?.choices?.[0]?.message?.content || "{}");
    } catch {
        return NextResponse.json({ error: "Could not parse revision plan." }, { status: 500 });
    }

    const nextTheme = ALLOWED_THEMES.has(patch.updatedTheme) ? patch.updatedTheme : currentTheme;
    const nextLayout = ALLOWED_LAYOUTS.has(patch.updatedLayout) ? patch.updatedLayout : currentLayout;
    const nextVoice = ALLOWED_VOICES.has(patch.updatedVoice) ? patch.updatedVoice : currentVoice;
    const nextVisualStyle = patch.updatedVisualStyle === "motion" ? "motion" : patch.updatedVisualStyle === "avatar" ? "avatar" : currentVisualStyle;

    const regenPamphletIdx = Array.isArray(patch.regeneratePamphletImages)
        ? patch.regeneratePamphletImages.filter((n) => Number.isInteger(n) && n >= 0 && n < 2)
        : [];
    const regenReelIdx = Array.isArray(patch.regenerateReelSceneIndices)
        ? patch.regenerateReelSceneIndices.filter((n) => Number.isInteger(n) && n >= 0 && n < 5)
        : [];
    let regenAudioIdx = Array.isArray(patch.regenerateAudioSceneIndices)
        ? patch.regenerateAudioSceneIndices.filter((n) => Number.isInteger(n) && n >= 0 && n < 5)
        : [];

    if (nextVoice !== currentVoice && currentReel?.scenes?.length) {
        regenAudioIdx = currentReel.scenes.map((_, i) => i);
    }

    const needsMediaRegen = regenPamphletIdx.length > 0 || regenReelIdx.length > 0 || (includeVoiceover && regenAudioIdx.length > 0);
    let updatedUsage = usageCheck;

    // Text/color/layout-only edits are FREE (0 credits); Avatar/Visual/Voice regeneration uses only 1 credit!
    if (needsMediaRegen) {
        const deduct = await deductPromptStudioCredits(user.id, 1, user);
        if (!deduct.ok) {
            const { rawMeta, ...safeU } = deduct.usage || {};
            return NextResponse.json({ error: deduct.error, usage: safeU }, { status: deduct.status || 402 });
        }
        updatedUsage = deduct.usage;
    }

    const tasks = [];
    const newPamphletImgs = {};
    const newReelImgs = {};
    const newReelAudios = {};

    if (patch.pamphlet && regenPamphletIdx.length) {
        const prompts = Array.isArray(patch.pamphlet.illustrationPrompts) ? patch.pamphlet.illustrationPrompts : [];
        regenPamphletIdx.forEach((idx) => {
            const p = prompts[idx] || prompts[0] || instruction;
            tasks.push(
                generateSceneArt(p, nextVisualStyle).then((url) => {
                    if (url) newPamphletImgs[idx] = url;
                })
            );
        });
    }

    const patchedScenes = Array.isArray(patch.reel?.scenes) ? patch.reel.scenes : [];
    if (patchedScenes.length) {
        regenReelIdx.forEach((idx) => {
            const sc = patchedScenes[idx];
            if (!sc || sc.role === "steps") return;
            const p = sc.illustrationPrompt || `${instruction} — scene ${idx + 1}`;
            tasks.push(
                generateSceneArt(p, nextVisualStyle).then((url) => {
                    if (url) newReelImgs[idx] = url;
                })
            );
        });

        if (includeVoiceover && regenAudioIdx.length) {
            regenAudioIdx.forEach((idx) => {
                const sc = patchedScenes[idx];
                if (!sc?.narration) return;
                tasks.push(
                    generateSceneVoiceover(sc.narration, language, nextVoice).then((audioUrl) => {
                        if (audioUrl) newReelAudios[idx] = audioUrl;
                    })
                );
            });
        }
    }

    await Promise.all(tasks);

    // Merge newly generated assets cleanly while preserving untouched scene images & audios!
    let mergedPamphlet = null;
    if (currentPamphlet && patch.pamphlet) {
        const existingImgs = Array.isArray(currentPamphlet.images) ? [...currentPamphlet.images] : [];
        Object.entries(newPamphletImgs).forEach(([idxStr, url]) => {
            existingImgs[Number(idxStr)] = url;
        });
        mergedPamphlet = {
            ...currentPamphlet,
            ...patch.pamphlet,
            images: existingImgs.filter(Boolean),
        };
    }

    let mergedReel = null;
    if (currentReel && patchedScenes.length) {
        const existingScenes = Array.isArray(currentReel.scenes) ? currentReel.scenes : [];
        mergedReel = {
            ...currentReel,
            title: patch.reel?.title || currentReel.title,
            scenes: patchedScenes.slice(0, 5).map((sc, idx) => {
                const prev = existingScenes[idx] || {};
                return {
                    ...prev,
                    ...sc,
                    imageUrl: newReelImgs[idx] || prev.imageUrl || "",
                    audioUrl: newReelAudios[idx] || prev.audioUrl || "",
                };
            }),
        };
    }

    const { rawMeta: _ignored, ...publicUsage } = updatedUsage || {};

    return NextResponse.json({
        ok: true,
        assistantSummary: patch.assistantSummary || "Updated your design as requested!",
        theme: nextTheme,
        layout: nextLayout,
        voice: nextVoice,
        visualStyle: nextVisualStyle,
        pamphlet: mergedPamphlet,
        reel: mergedReel,
        socialCaption: patch.socialCaption || "",
        creditsUsed: needsMediaRegen ? 1 : 0,
        usage: publicUsage,
    });
}
