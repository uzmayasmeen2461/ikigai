import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "../../../lib/supabaseServer";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request) {
    const { user, error: authError } = await getAuthenticatedUser(request);
    if (authError || !user) {
        return NextResponse.json({ error: authError || "Not authenticated." }, { status: 401 });
    }

    if (!process.env.OPENAI_API_KEY) {
        return NextResponse.json({ error: "OPENAI_API_KEY is missing on the server." }, { status: 503 });
    }

    try {
        const formData = await request.formData();
        const audio = formData.get("audio");
        if (!audio || typeof audio === "string") {
            return NextResponse.json({ error: "No audio recording received." }, { status: 400 });
        }

        const outForm = new FormData();
        const fileName = audio.name || "voice-prompt.webm";
        outForm.append("file", audio, fileName);
        outForm.append("model", "whisper-1");
        outForm.append(
            "prompt",
            "User speaking in Hindi, Hinglish, Urdu, Telugu, Tamil, Marathi, English, or any local Indian language describing their shop, service, or content creator reel idea."
        );

        const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
            },
            body: outForm,
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            return NextResponse.json(
                { error: data?.error?.message || "Could not understand audio. Please try speaking again." },
                { status: 502 }
            );
        }

        const text = String(data?.text || "").trim();
        if (!text) {
            return NextResponse.json({ error: "We couldn't hear any words. Tap the mic and speak clearly." }, { status: 400 });
        }

        // Detect likely preferred output language from transcript script/words
        const hasDevanagari = /[\u0900-\u097F]/.test(text);
        const hasHinglishWords = /\b(meri|mera|hamari|hamara|dukaan|dukan|shop hai|banakar|banao|chahiye|mujhe|aap|kaise|kya|offer hai|video|reel)\b/i.test(text);
        const suggestedLanguage = hasDevanagari || hasHinglishWords ? "Hinglish" : "English";

        return NextResponse.json({ text, suggestedLanguage });
    } catch (err) {
        return NextResponse.json({ error: err?.message || "Voice transcription failed." }, { status: 500 });
    }
}
