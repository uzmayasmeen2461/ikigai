"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
    Check,
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    Copy,
    Download,
    Film,
    Image as ImageIcon,
    LayoutTemplate,
    Loader2,
    MessageCircle,
    Mic,
    Pencil,
    RefreshCw,
    Send,
    SlidersHorizontal,
    Sparkles,
    Square,
    Upload,
    UserRound,
    Volume2,
    Wand2,
} from "lucide-react";
import { getAuthToken } from "../../../app/lib/supabase";
import { uploadVideoFileDirect } from "../../../app/lib/uploadMediaClient";
import { AuthGate } from "../../AuthGate";
import { DashboardShell } from "../../DashboardShell";
import { FeedbackMessage } from "../../DashboardUI";
import {
    PROMPT_LAYOUTS,
    PROMPT_THEMES,
    pickFreshLayoutId,
    renderExplainerReelBlob,
    renderPamphletToDataUrl,
} from "./promptRenderers";

const VOICE_OPTIONS = [
    { id: "elizabeth", label: "Elizabeth", tag: "Calm Female · Default" },
    { id: "sage", label: "Warm Studio", tag: "Female" },
    { id: "nova", label: "Friendly Clear", tag: "Female" },
    { id: "echo", label: "Calm Male", tag: "Male" },
    { id: "onyx", label: "Deep Male", tag: "Male" },
];

const DEFAULT_CHIPS = [
    { label: "Promote My Shop", prompt: "Meri shop ke liye ek AI avatar marketing video aur poster banakar do — best quality aur WhatsApp order offer" },
    { label: "Creator Tips Reel", prompt: "Content creator Hinglish reel: 3 simple tips that save hours every week" },
    { label: "Weekend Offer", prompt: "Special weekend offer poster & AI video for my business" },
];

const QUICK_EDIT_CHIPS = [
    { label: "Change Avatar", instruction: "Is video me avatar badaldo, naya aur fresh character lagao" },
    { label: "New Look & Feel", instruction: "Poster aur video ka color theme aur look and feel change kardo" },
    { label: "Switch to Male Voice", instruction: "Video me calm male voice lagado" },
    { label: "Remove Offer Banner", instruction: "Poster se offer banner hata do aur clean look rakho" },
];

export function PromptStudioPage() {
    const [step, setStep] = useState(1); // 1 = Speak/Type & Generate, 2 = Ready Results + Voice Edit
    const [prompt, setPrompt] = useState("");
    const [quickChips, setQuickChips] = useState(DEFAULT_CHIPS);
    const [detectedBizLabel, setDetectedBizLabel] = useState("");

    // Compact options
    const [outputType, setOutputType] = useState("both"); // "both" | "reel" | "pamphlet"
    const [visualStyle, setVisualStyle] = useState("avatar"); // "avatar" | "motion"
    const [language, setLanguage] = useState("Hinglish"); // "Hinglish" | "English" | "Hindi"
    const [voice, setVoice] = useState("elizabeth"); // Calm female Elizabeth default
    const [themeId, setThemeId] = useState("vibrant_green");
    const [layoutId, setLayoutId] = useState(() => pickFreshLayoutId());
    const [userPickedTheme, setUserPickedTheme] = useState(false);
    const [includeVoiceover, setIncludeVoiceover] = useState(true);
    const [showCustomize, setShowCustomize] = useState(false);

    // Unified Live Word-by-Word Voice Engine (Native Android Bridge -> Pure Web SpeechRecognition -> Rolling Live Whisper)
    const [voiceTarget, setVoiceTarget] = useState(""); // "" | "prompt" | "edit"
    const [voiceModeLabel, setVoiceModeLabel] = useState("");
    const [recordSec, setRecordSec] = useState(0);
    const [liveInterim, setLiveInterim] = useState("");
    const [transcribing, setTranscribing] = useState(false);
    const recognitionRef = useRef(null);
    const mediaRecorderRef = useRef(null);
    const audioChunksRef = useRef([]);
    const recordTimerRef = useRef(null);
    const whisperLiveTimerRef = useRef(null);
    const whisperInFlightRef = useRef(false);
    const wantListeningRef = useRef(false);
    const speechCapturedRef = useRef("");
    const committedTextRef = useRef("");
    const lastTurnTextRef = useRef("");
    const activeTargetRef = useRef("");
    const promptInputRef = useRef(null);
    const editInputRef = useRef(null);

    // Step 2 Voice/Text Edit state
    const [editInstruction, setEditInstruction] = useState("");
    const [revising, setRevising] = useState(false);

    // Generation state
    const [generating, setGenerating] = useState(false);
    const [genStatus, setGenStatus] = useState("");
    const [reelProgress, setReelProgress] = useState(0);
    const [message, setMessage] = useState({ type: "", text: "" });

    // User's Business / Creator Profile auto-loaded from ORVA
    const [brand, setBrand] = useState({
        shopName: "",
        contactName: "",
        whatsapp: "",
        phone: "",
        website: "",
        address: "",
        city: "",
        category: "",
        logoDataUrl: "",
    });

    // Generated Outputs
    const [pamphletData, setPamphletData] = useState(null);
    const [pamphletPreviewUrl, setPamphletPreviewUrl] = useState("");
    const [reelData, setReelData] = useState(null);
    const [reelVideoUrl, setReelVideoUrl] = useState("");
    const [reelBlob, setReelBlob] = useState(null);
    const [reelMime, setReelMime] = useState("video/webm");
    const [socialCaption, setSocialCaption] = useState("");
    const [editingPamphlet, setEditingPamphlet] = useState(false);
    const [copiedCaption, setCopiedCaption] = useState(false);

    // Credits & Save/Publish states
    const [usage, setUsage] = useState(null);
    const [savingProduct, setSavingProduct] = useState(false);
    const [savedProduct, setSavedProduct] = useState(null);
    const [savingReel, setSavingReel] = useState(false);
    const [savedReel, setSavedReel] = useState(null);
    const [downloadingReel, setDownloadingReel] = useState(false);
    const [publishingChannel, setPublishingChannel] = useState("");
    const logoInputRef = useRef(null);

    const selectedCreditCost = outputType === "both" ? 4 : outputType === "reel" ? 3 : 1;
    const hasEnoughCredits = !usage || usage.unlimited || usage.remainingCredits >= selectedCreditCost;

    useEffect(() => {
        let active = true;
        async function loadInitial() {
            try {
                const token = await getAuthToken();
                if (!token) return;
                const [sfRes, usageRes] = await Promise.all([
                    fetch("/api/client/google-storefront", { headers: { Authorization: `Bearer ${token}` } }).catch(() => null),
                    fetch("/api/prompt-studio/usage", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }).catch(() => null),
                ]);
                if (!active) return;

                let loadedName = "";
                let loadedCat = "";

                if (sfRes?.ok) {
                    const data = await sfRes.json().catch(() => ({}));
                    if (data?.storefront) {
                        const sf = data.storefront;
                        const cleanName = /^(orva partner store|orva software)$/i.test(String(sf.shopName || "").trim())
                            ? ""
                            : sf.shopName || "";
                        const shopWebsite = sf.slug ? `orva.digital/shop/${sf.slug}` : "";
                        loadedName = cleanName;
                        loadedCat = sf.category || "";
                        setBrand((prev) => ({
                            ...prev,
                            shopName: cleanName,
                            contactName: sf.contactName || "",
                            whatsapp: sf.whatsapp || "",
                            phone: sf.phone || "",
                            website: sf.website || shopWebsite,
                            address: sf.address || "",
                            city: sf.city || "",
                            category: sf.category || "",
                        }));
                    }
                }

                if (usageRes?.ok) {
                    const usageData = await usageRes.json().catch(() => ({}));
                    if (usageData?.usage) setUsage(usageData.usage);
                    if (Array.isArray(usageData?.quickChips) && usageData.quickChips.length) {
                        setQuickChips(usageData.quickChips);
                    }
                    const dbiz = usageData?.detectedBusiness || {};
                    const cleanDetectedName = /^(orva partner store|orva software)$/i.test(String(dbiz.shopName || "").trim())
                        ? ""
                        : dbiz.shopName || "";
                    const labelParts = [loadedName || cleanDetectedName, loadedCat || dbiz.category].filter(Boolean);
                    if (labelParts.length) setDetectedBizLabel(labelParts.join(" · "));
                    if (!loadedName && cleanDetectedName) {
                        setBrand((prev) => ({
                            ...prev,
                            shopName: prev.shopName || cleanDetectedName,
                            category: prev.category || dbiz.category || "",
                            city: prev.city || dbiz.city || "",
                        }));
                    }
                }
            } catch {
                // optional preload
            }
        }
        loadInitial();
        return () => {
            active = false;
            stopActiveVoice();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Live re-render poster canvas whenever data, brand, theme, OR layout changes!
    useEffect(() => {
        let cancelled = false;
        if (!pamphletData) return;
        renderPamphletToDataUrl(pamphletData, brand, themeId, layoutId).then((url) => {
            if (!cancelled) setPamphletPreviewUrl(url);
        });
        return () => {
            cancelled = true;
        };
    }, [pamphletData, brand, themeId, layoutId]);

    function handleLogoUpload(e) {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => setBrand((prev) => ({ ...prev, logoDataUrl: String(reader.result || "") }));
        reader.readAsDataURL(file);
    }

    function writeVoiceTextToTarget(target, text) {
        const clean = String(text || "").replace(/\s+/g, " ").trim();
        if (target === "prompt") {
            setPrompt(clean);
            if (promptInputRef.current) {
                promptInputRef.current.scrollTop = promptInputRef.current.scrollHeight;
            }
        } else {
            setEditInstruction(clean);
            if (editInputRef.current) {
                editInputRef.current.scrollLeft = editInputRef.current.scrollWidth;
            }
        }
    }

    function stopActiveVoice() {
        wantListeningRef.current = false;

        try {
            if (typeof window !== "undefined" && window.OrvaNativeVoice?.stopListening) {
                window.OrvaNativeVoice.stopListening();
            }
        } catch {}

        try {
            if (recognitionRef.current) {
                recognitionRef.current.onend = null;
                recognitionRef.current.onresult = null;
                recognitionRef.current.onerror = null;
                recognitionRef.current.stop();
            }
        } catch {}
        recognitionRef.current = null;

        if (whisperLiveTimerRef.current) {
            clearInterval(whisperLiveTimerRef.current);
            whisperLiveTimerRef.current = null;
        }

        try {
            if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
                mediaRecorderRef.current.stop();
            }
        } catch {}

        if (recordTimerRef.current) {
            clearInterval(recordTimerRef.current);
            recordTimerRef.current = null;
        }
        setVoiceTarget("");
        setVoiceModeLabel("");
        setLiveInterim("");
        setRecordSec(0);
    }

    function startRecordTimer() {
        if (recordTimerRef.current) clearInterval(recordTimerRef.current);
        recordTimerRef.current = setInterval(() => {
            setRecordSec((s) => {
                if (s >= 55) {
                    stopActiveVoice();
                    return s;
                }
                return s + 1;
            });
        }, 1000);
    }

    async function transcribeRollingAudioBlob(blob, mimeType, target, isFinalPass) {
        if (!blob || blob.size < 450) return;
        if (!isFinalPass && whisperInFlightRef.current) return;
        whisperInFlightRef.current = true;
        if (isFinalPass) setTranscribing(true);
        try {
            const token = await getAuthToken();
            const ext = String(mimeType || "").includes("mp4") ? "m4a" : "webm";
            const form = new FormData();
            form.append("audio", blob, `voice.${ext}`);
            const res = await fetch("/api/prompt-studio/transcribe", {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` },
                body: form,
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data?.text) {
                const spoken = String(data.text || "").trim();
                if (spoken) {
                    speechCapturedRef.current = spoken;
                    const combined = [committedTextRef.current, spoken].filter(Boolean).join(" ");
                    writeVoiceTextToTarget(target, combined);
                    setLiveInterim(isFinalPass ? "" : spoken);
                    if (isFinalPass && target === "prompt" && data.suggestedLanguage) {
                        setLanguage(data.suggestedLanguage);
                    }
                }
            } else if (isFinalPass && !speechCapturedRef.current) {
                setMessage({ type: "error", text: data?.error || "Could not hear clearly. Please speak again." });
            }
        } catch {
            if (isFinalPass && !speechCapturedRef.current) {
                setMessage({ type: "error", text: "Voice transcription failed. Please try again or type." });
            }
        } finally {
            whisperInFlightRef.current = false;
            if (isFinalPass) setTranscribing(false);
        }
    }

    /**
     * Live Rolling-Chunk Whisper Mode:
     * Streams accumulated valid-header audio chunks every ~2.8s so words appear LIVE even on browsers without SpeechRecognition!
     */
    async function startLiveWhisperFallback(target, isCapacitorNative) {
        if (!navigator?.mediaDevices?.getUserMedia || typeof window.MediaRecorder === "undefined") {
            stopActiveVoice();
            if (isCapacitorNative) {
                (target === "prompt" ? promptInputRef.current : editInputRef.current)?.focus();
                setMessage({
                    type: "info",
                    text: "Tap the 🎤 mic icon on your phone keyboard to speak live right now!",
                });
            } else {
                setMessage({ type: "error", text: "Microphone is not supported on this browser. Please type your idea." });
            }
            return;
        }

        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            if (!wantListeningRef.current) {
                stream.getTracks().forEach((t) => t.stop());
                return;
            }
            const mimeCandidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
            const mimeType = mimeCandidates.find((m) => window.MediaRecorder?.isTypeSupported?.(m)) || "";
            const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
            audioChunksRef.current = [];
            mediaRecorderRef.current = recorder;
            setVoiceModeLabel("Live AI Mic");

            recorder.ondataavailable = (e) => {
                if (e.data && e.data.size > 0) audioChunksRef.current.push(e.data);
            };

            recorder.onstop = async () => {
                stream.getTracks().forEach((t) => t.stop());
                if (whisperLiveTimerRef.current) {
                    clearInterval(whisperLiveTimerRef.current);
                    whisperLiveTimerRef.current = null;
                }
                const finalBlob = new Blob(audioChunksRef.current, { type: recorder.mimeType || "audio/webm" });
                await transcribeRollingAudioBlob(finalBlob, recorder.mimeType, target, true);
            };

            recorder.start(1000);
            startRecordTimer();

            // Stream live updates every 2.8 seconds while user is still speaking
            whisperLiveTimerRef.current = setInterval(() => {
                if (!wantListeningRef.current || audioChunksRef.current.length === 0) return;
                const partialBlob = new Blob(audioChunksRef.current, { type: recorder.mimeType || "audio/webm" });
                transcribeRollingAudioBlob(partialBlob, recorder.mimeType, target, false);
            }, 2800);
        } catch {
            stopActiveVoice();
            if (isCapacitorNative) {
                (target === "prompt" ? promptInputRef.current : editInputRef.current)?.focus();
                setMessage({
                    type: "info",
                    text: "Tip: Tap the 🎤 mic icon on your phone keyboard to speak live (full built-in voice is arriving in ORVA Android v1.0.1).",
                });
            } else {
                setMessage({ type: "error", text: "Please allow microphone permission in your browser to speak your idea." });
            }
        }
    }

    /**
     * 3-Tier Crash-Proof Live Voice Engine:
     * Tier 1: Native Android SpeechRecognizer bridge (window.OrvaNativeVoice) -> real-time word-by-word, zero crashes
     * Tier 2: Pure Web SpeechRecognition (Web / Chrome Mobile / Website PWA) -> NEVER runs MediaRecorder concurrently (no mic conflict!)
     * Tier 3: Rolling Live Whisper Fallback (Firefox / OEM browsers / older Android v1.0.0 without native bridge)
     */
    async function toggleVoiceFor(target) {
        if (voiceTarget === target) {
            stopActiveVoice();
            return;
        }
        if (voiceTarget) {
            stopActiveVoice();
        }

        setMessage({ type: "", text: "" });
        activeTargetRef.current = target;
        wantListeningRef.current = true;
        speechCapturedRef.current = "";
        lastTurnTextRef.current = "";
        committedTextRef.current = (target === "prompt" ? prompt : editInstruction).trim();
        setLiveInterim("");
        setVoiceTarget(target);
        setRecordSec(0);

        const langTag = language === "Hindi" ? "hi-IN" : "en-IN";
        const isCapacitorNative =
            typeof window !== "undefined" &&
            Boolean(window.Capacitor?.isNativePlatform?.() || window.Capacitor?.platform === "android");
        const nativeVoice =
            typeof window !== "undefined" && window.OrvaNativeVoice ? window.OrvaNativeVoice : null;

        // TIER 1: Native Android App with built-in SpeechRecognizer bridge (v1.0.1+)
        if (nativeVoice && typeof nativeVoice.startListening === "function") {
            let nativeSupported = false;
            try {
                nativeSupported = Boolean(nativeVoice.isSupported?.());
            } catch {
                nativeSupported = false;
            }
            if (nativeSupported) {
                setVoiceModeLabel("Live Voice");
                window.__orvaNativeVoiceEvent = (eventType, payload) => {
                    if (!wantListeningRef.current && eventType !== "stopped") return;
                    if (eventType === "listening") {
                        setVoiceModeLabel("Listening Live");
                    } else if (eventType === "partial") {
                        const part = String(payload || "").trim();
                        if (part) {
                            speechCapturedRef.current = part;
                            setLiveInterim(part);
                            writeVoiceTextToTarget(target, [committedTextRef.current, part].filter(Boolean).join(" "));
                        }
                    } else if (eventType === "final") {
                        const fin = String(payload || "").trim();
                        if (fin) {
                            committedTextRef.current = [committedTextRef.current, fin].filter(Boolean).join(" ").trim();
                            speechCapturedRef.current = committedTextRef.current;
                            setLiveInterim("");
                            writeVoiceTextToTarget(target, committedTextRef.current);
                        }
                    } else if (eventType === "unavailable") {
                        startLiveWhisperFallback(target, true);
                    } else if (eventType === "error") {
                        stopActiveVoice();
                        setMessage({ type: "error", text: String(payload || "Microphone error. Please try again.") });
                    } else if (eventType === "stopped") {
                        stopActiveVoice();
                    }
                };
                startRecordTimer();
                try {
                    nativeVoice.startListening(langTag);
                    return;
                } catch {
                    // Fall through cleanly to Whisper fallback
                }
            }
        }

        // CRITICAL: Never call browser webkitSpeechRecognition inside Capacitor Android WebView!
        // Android System WebView crashes abruptly if webkitSpeechRecognition.start() is called on it.
        if (isCapacitorNative) {
            await startLiveWhisperFallback(target, true);
            return;
        }

        // TIER 2: Pure Web SpeechRecognition (Website, Mobile Chrome, Website-Downloaded PWA, Edge, Safari)
        // NEVER runs MediaRecorder in parallel — so nothing steals the microphone from live word streaming!
        const SpeechRecognitionCtor =
            typeof window !== "undefined"
                ? window.SpeechRecognition || window.webkitSpeechRecognition
                : null;

        if (SpeechRecognitionCtor) {
            const isAndroidBrowser = /Android/i.test(navigator.userAgent || "");
            setVoiceModeLabel("Listening Live");
            startRecordTimer();

            const startWebSpeechTurn = () => {
                if (!wantListeningRef.current) return;
                try {
                    const rec = new SpeechRecognitionCtor();
                    // On Android Chrome, continuous=true causes duplicate/stalled interim text;
                    // continuous=false + instant auto-restart on onend gives silky smooth Antigravity-style live words!
                    rec.continuous = !isAndroidBrowser;
                    rec.interimResults = true;
                    rec.maxAlternatives = 1;
                    rec.lang = langTag;
                    lastTurnTextRef.current = "";

                    rec.onresult = (event) => {
                        let turnFinal = "";
                        let turnInterim = "";
                        for (let i = 0; i < event.results.length; i += 1) {
                            const piece = event.results[i][0]?.transcript || "";
                            if (event.results[i].isFinal) turnFinal += `${piece} `;
                            else turnInterim += piece;
                        }
                        const turnCombined = `${turnFinal}${turnInterim}`.replace(/\s+/g, " ").trim();
                        if (turnCombined) {
                            lastTurnTextRef.current = turnCombined;
                            speechCapturedRef.current = turnCombined;
                            const fullText = [committedTextRef.current, turnCombined].filter(Boolean).join(" ");
                            writeVoiceTextToTarget(target, fullText);
                        }
                        setLiveInterim(turnInterim.trim());
                    };

                    rec.onerror = (ev) => {
                        const code = ev?.error || "";
                        if (!wantListeningRef.current) return;
                        if (code === "no-speech" || code === "aborted") {
                            return; // onend will smoothly restart if still listening
                        }
                        if (code === "not-allowed" || code === "service-not-allowed") {
                            stopActiveVoice();
                            setMessage({
                                type: "error",
                                text: "Please allow Microphone permission in your browser settings and tap Speak again.",
                            });
                            return;
                        }
                        // If live browser speech engine is unavailable (e.g. Brave/OEM browser), switch cleanly to Live Whisper
                        if (!speechCapturedRef.current) {
                            try {
                                rec.onend = null;
                                rec.stop();
                            } catch {}
                            recognitionRef.current = null;
                            startLiveWhisperFallback(target, false);
                        }
                    };

                    rec.onend = () => {
                        if (lastTurnTextRef.current) {
                            committedTextRef.current = [committedTextRef.current, lastTurnTextRef.current]
                                .filter(Boolean)
                                .join(" ")
                                .trim();
                            lastTurnTextRef.current = "";
                            writeVoiceTextToTarget(target, committedTextRef.current);
                        }
                        setLiveInterim("");
                        if (wantListeningRef.current) {
                            setTimeout(() => {
                                if (wantListeningRef.current) startWebSpeechTurn();
                            }, 140);
                        }
                    };

                    recognitionRef.current = rec;
                    rec.start();
                } catch {
                    if (!speechCapturedRef.current) {
                        startLiveWhisperFallback(target, false);
                    }
                }
            };

            startWebSpeechTurn();
            return;
        }

        // TIER 3: Browser has no SpeechRecognition (e.g. Firefox) -> Live Rolling Whisper
        await startLiveWhisperFallback(target, false);
    }

    async function handleGenerateNow(e) {
        e?.preventDefault?.();
        if (voiceTarget) stopActiveVoice();

        if (!prompt.trim() || prompt.trim().length < 4) {
            setMessage({ type: "error", text: "Tap Speak or type a short idea first." });
            return;
        }
        if (!hasEnoughCredits) {
            setMessage({ type: "error", text: "Not enough AI Studio credits left. Contact ORVA Admin to add credits." });
            return;
        }

        // Automatically pick a FRESH poster layout (and fresh color theme if user didn't lock one) every time!
        const nextLayout = pickFreshLayoutId(layoutId);
        let nextTheme = themeId;
        if (!userPickedTheme) {
            const themeIds = Object.keys(PROMPT_THEMES).filter((id) => id !== themeId);
            nextTheme = themeIds[Math.floor(Math.random() * themeIds.length)] || themeId;
        }
        setLayoutId(nextLayout);
        setThemeId(nextTheme);

        setGenerating(true);
        setReelProgress(0);
        setSavedProduct(null);
        setSavedReel(null);
        setEditInstruction("");
        setMessage({ type: "", text: "" });
        setGenStatus(
            visualStyle === "avatar"
                ? "Creating your AI Avatar scenes & Elizabeth voiceover..."
                : "Creating your Poster & Animated Reel..."
        );

        try {
            const token = await getAuthToken();
            const res = await fetch("/api/prompt-studio/generate", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    prompt: prompt.trim(),
                    outputType,
                    visualStyle,
                    language,
                    voice,
                    theme: nextTheme,
                    businessInfo: brand,
                    includeVoiceover,
                }),
            });
            const data = await res.json();
            if (data?.usage) setUsage(data.usage);
            if (!res.ok) {
                throw new Error(data?.error || "Generation failed.");
            }

            setSocialCaption(data.socialCaption || "");

            if (data.pamphlet) {
                setPamphletData(data.pamphlet);
                const previewUrl = await renderPamphletToDataUrl(data.pamphlet, brand, nextTheme, nextLayout);
                setPamphletPreviewUrl(previewUrl);
            } else {
                setPamphletData(null);
                setPamphletPreviewUrl("");
            }

            if (data.reel) {
                setReelData(data.reel);
                setGenStatus("Rendering your animated video with voiceover...");
                const rendered = await renderExplainerReelBlob(data.reel, brand, nextTheme, setReelProgress);
                setReelBlob(rendered.blob);
                setReelMime(rendered.mimeType);
                setReelVideoUrl(URL.createObjectURL(rendered.blob));
            } else {
                setReelData(null);
                setReelBlob(null);
                setReelVideoUrl("");
            }

            setStep(2);
            setMessage({ type: "success", text: "Ready! Want to tweak the avatar, colors, or text? Use Voice Edit below." });
        } catch (err) {
            setMessage({ type: "error", text: err?.message || "Could not complete generation." });
        } finally {
            setGenerating(false);
            setGenStatus("");
        }
    }

    async function handleVoiceRevision(overrideText = "") {
        if (voiceTarget) stopActiveVoice();
        const instr = String(overrideText || editInstruction || "").trim();
        if (!instr || instr.length < 2) {
            setMessage({ type: "error", text: 'Speak or type what you want to change (e.g. "Is video me avatar badaldo").' });
            return;
        }

        setRevising(true);
        setReelProgress(0);
        setSavedProduct(null);
        setSavedReel(null);
        setMessage({ type: "", text: "" });
        setGenStatus("Applying your requested changes...");

        try {
            const token = await getAuthToken();
            const res = await fetch("/api/prompt-studio/revise", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    instruction: instr,
                    pamphlet: pamphletData,
                    reel: reelData,
                    theme: themeId,
                    layout: layoutId,
                    voice,
                    visualStyle,
                    language,
                    includeVoiceover,
                }),
            });
            const data = await res.json();
            if (data?.usage) setUsage(data.usage);
            if (!res.ok) {
                throw new Error(data?.error || "Could not apply changes.");
            }

            const nextTheme = data.theme || themeId;
            const nextLayout = data.layout || layoutId;
            const nextVoice = data.voice || voice;
            const nextStyle = data.visualStyle || visualStyle;

            setThemeId(nextTheme);
            setLayoutId(nextLayout);
            setVoice(nextVoice);
            setVisualStyle(nextStyle);
            if (data.socialCaption) setSocialCaption(data.socialCaption);

            if (data.pamphlet) {
                setPamphletData(data.pamphlet);
                const updatedUrl = await renderPamphletToDataUrl(data.pamphlet, brand, nextTheme, nextLayout);
                setPamphletPreviewUrl(updatedUrl);
            }

            if (data.reel) {
                setReelData(data.reel);
                setGenStatus("Re-rendering your updated video...");
                const rendered = await renderExplainerReelBlob(data.reel, brand, nextTheme, setReelProgress);
                setReelBlob(rendered.blob);
                setReelMime(rendered.mimeType);
                setReelVideoUrl(URL.createObjectURL(rendered.blob));
            }

            setEditInstruction("");
            setMessage({
                type: "success",
                text: `${data.assistantSummary || "Changes applied!"}${data.creditsUsed ? ` (${data.creditsUsed} credit used)` : " (Free edit!)"}`,
            });
        } catch (err) {
            setMessage({ type: "error", text: err?.message || "Revision failed." });
        } finally {
            setRevising(false);
            setGenStatus("");
        }
    }

    function cyclePosterDesign() {
        const idx = PROMPT_LAYOUTS.findIndex((l) => l.id === layoutId);
        const nextLayout = PROMPT_LAYOUTS[(idx + 1) % PROMPT_LAYOUTS.length].id;
        setLayoutId(nextLayout);
    }

    async function handleSavePamphletToProducts() {
        if (!pamphletPreviewUrl) return null;
        setSavingProduct(true);
        setMessage({ type: "", text: "" });
        try {
            const token = await getAuthToken();
            const title = [pamphletData?.topHeadline, pamphletData?.accentHeadline]
                .filter(Boolean)
                .join(" — ")
                .slice(0, 80) || "AI Marketing Poster";

            const res = await fetch("/api/inventory", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    name: title,
                    product_name: title,
                    category: brand.category || "Offers & Promotions",
                    price: 0,
                    stock: 10,
                    status: "in_stock",
                    description: socialCaption || pamphletData?.subheadline || prompt,
                    notes: socialCaption || pamphletData?.subheadline || prompt,
                    image_url: pamphletPreviewUrl,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data?.error || "Could not save poster to Products.");
            const created = data.product || data.products?.[0] || data;
            setSavedProduct(created);
            setMessage({ type: "success", text: "Saved to Products!" });
            return created;
        } catch (err) {
            setMessage({ type: "error", text: err?.message || "Could not save to Products." });
            return null;
        } finally {
            setSavingProduct(false);
        }
    }

    async function handleSaveReelToLibrary() {
        if (!reelBlob) return null;
        setSavingReel(true);
        setMessage({ type: "", text: "" });
        try {
            const token = await getAuthToken();
            const ext = reelMime.includes("mp4") ? "mp4" : "webm";
            const file = new File([reelBlob], `orva-ai-reel-${Date.now()}.${ext}`, { type: reelMime });
            const uploadedUrl = await uploadVideoFileDirect(file, token);
            if (!uploadedUrl) throw new Error("Video upload did not return a public URL.");

            const res = await fetch("/api/reels", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    basic_video_url: uploadedUrl,
                    product_ids: savedProduct?.id ? [savedProduct.id] : [],
                    selected_image_urls: pamphletPreviewUrl ? [pamphletPreviewUrl] : [],
                    hook_text: reelData?.title || "ORVA AI Reel",
                    cta_text: brand.whatsapp || "DM to order",
                    music_style: "ai-voiceover",
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data?.error || "Could not save video to Reels.");
            const saved = { ...data.reel, publicUrl: uploadedUrl };
            setSavedReel(saved);
            setMessage({ type: "success", text: "Saved to Reels library!" });
            return saved;
        } catch (err) {
            setMessage({ type: "error", text: err?.message || "Could not save Reel." });
            return null;
        } finally {
            setSavingReel(false);
        }
    }

    async function handlePublishPamphlet(channel) {
        setPublishingChannel(`pamphlet-${channel}`);
        setMessage({ type: "", text: "" });
        try {
            const prod = savedProduct?.id ? savedProduct : await handleSavePamphletToProducts();
            if (!prod?.id) return;
            const token = await getAuthToken();
            const endpoint =
                channel === "instagram"
                    ? "/api/instagram/publish-product"
                    : "/api/facebook/page/publish-product";
            const res = await fetch(endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({ productId: prod.id, caption: socialCaption }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data?.error || `Could not publish to ${channel}.`);
            setMessage({
                type: "success",
                text: `Published live to ${channel === "instagram" ? "Instagram" : "Facebook Page"}!`,
            });
        } catch (err) {
            setMessage({ type: "error", text: err?.message || `Publish to ${channel} failed.` });
        } finally {
            setPublishingChannel("");
        }
    }

    async function handlePublishReel(channel) {
        setPublishingChannel(`reel-${channel}`);
        setMessage({ type: "", text: "" });
        try {
            const reelObj = savedReel?.publicUrl ? savedReel : await handleSaveReelToLibrary();
            if (!reelObj?.publicUrl) return;
            const token = await getAuthToken();
            const endpoint =
                channel === "instagram"
                    ? "/api/instagram/reels/test-publish"
                    : "/api/facebook/reels/test-publish";
            const res = await fetch(endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    caption: socialCaption,
                    reel: {
                        name: reelData?.title || "ORVA AI Reel",
                        reel_video_url: reelObj.publicUrl,
                        reel_hook: reelData?.scenes?.[0]?.headlinePrefix || reelData?.title || "",
                        reel_caption: socialCaption,
                        reel_cta: brand.whatsapp || "DM to order",
                    },
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data?.error || `Could not publish Reel to ${channel}.`);
            setMessage({
                type: "success",
                text: `Video published live to ${channel === "instagram" ? "Instagram Reels" : "Facebook Reels"}!`,
            });
        } catch (err) {
            setMessage({ type: "error", text: err?.message || `Reel publish to ${channel} failed.` });
        } finally {
            setPublishingChannel("");
        }
    }

    function downloadPamphlet() {
        if (!pamphletPreviewUrl) return;
        const a = document.createElement("a");
        a.href = pamphletPreviewUrl;
        a.download = `orva-poster-${Date.now()}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setMessage({ type: "success", text: "Poster saved to your device!" });
    }

    async function downloadReel() {
        if (!reelVideoUrl && !reelBlob) return;
        const ext = reelMime.includes("mp4") ? "mp4" : "webm";
        const filename = `orva-ai-video-${Date.now()}.${ext}`;
        const isNativeAndroid = Boolean(typeof window !== "undefined" && window.Capacitor?.isNativePlatform?.());

        if (isNativeAndroid && reelBlob) {
            setDownloadingReel(true);
            try {
                let publicUrl = savedReel?.publicUrl || "";
                if (!publicUrl) {
                    const token = await getAuthToken();
                    const file = new File([reelBlob], filename, { type: reelMime });
                    publicUrl = await uploadVideoFileDirect(file, token);
                }
                if (publicUrl) {
                    const a = document.createElement("a");
                    a.href = publicUrl;
                    a.download = filename;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    setMessage({ type: "success", text: "Downloading video to your Downloads folder!" });
                    return;
                }
            } catch {
                // fallback
            } finally {
                setDownloadingReel(false);
            }
        }

        const a = document.createElement("a");
        a.href = reelVideoUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setMessage({ type: "success", text: "Video saved to your device!" });
    }

    function shareToWhatsApp() {
        const text = `${socialCaption || prompt}\n\n${brand.whatsapp ? `${brand.whatsapp}` : ""}`.trim();
        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
    }

    function shareToTelegram() {
        window.open(
            `https://t.me/share/url?url=${encodeURIComponent("https://www.orva.digital")}&text=${encodeURIComponent(socialCaption || prompt)}`,
            "_blank",
            "noopener,noreferrer"
        );
    }

    const currentLayoutLabel = PROMPT_LAYOUTS.find((l) => l.id === layoutId)?.label || "Fresh Design";

    return (
        <AuthGate allowedRoles="client">
            <DashboardShell
                role="client"
                eyebrow="AI Studio"
                title="AI Prompt Studio"
                description=""
            >
                <FeedbackMessage type={message.type} className="mb-3">{message.text}</FeedbackMessage>

                {/* Sleek 1-Line Credits & Step Pill Bar */}
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--white)] px-3.5 py-2.5 text-xs">
                    <div className="flex items-center gap-2 font-bold text-[var(--ink)]">
                        <Wand2 className="h-4 w-4 text-[var(--accent)]" />
                        {usage?.unlimited ? (
                            <span>Unlimited Credits</span>
                        ) : usage ? (
                            <span>
                                <strong className={usage.remainingCredits > 0 ? "text-[var(--accent)]" : "text-amber-600"}>
                                    {usage.remainingCredits} Credits
                                </strong>
                                <span className="font-medium text-[var(--mid)]"> · Poster 1 · Video 3</span>
                            </span>
                        ) : (
                            <span>Poster 1 cr · Video 3 cr</span>
                        )}
                    </div>

                    <div className="flex items-center gap-1.5">
                        {usage && !usage.unlimited && usage.remainingCredits <= 3 ? (
                            <a
                                href="https://wa.me/919281307982?text=Hi%20ORVA%20Admin%2C%20please%20add%20more%20AI%20Studio%20credits%20to%20my%20account."
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-extrabold text-white"
                            >
                                + Buy Credits
                            </a>
                        ) : null}

                        <div className="inline-flex rounded-full bg-[var(--surface)] p-0.5 text-[11px] font-bold">
                            <button
                                type="button"
                                onClick={() => setStep(1)}
                                className={`cursor-pointer rounded-full px-2.5 py-1 transition ${
                                    step === 1 ? "bg-[var(--accent)] text-white" : "text-[var(--mid)]"
                                }`}
                            >
                                1. Create
                            </button>
                            <button
                                type="button"
                                disabled={!pamphletPreviewUrl && !reelVideoUrl}
                                onClick={() => setStep(2)}
                                className={`cursor-pointer rounded-full px-2.5 py-1 transition disabled:opacity-40 ${
                                    step === 2 ? "bg-[var(--accent)] text-white" : "text-[var(--mid)]"
                                }`}
                            >
                                2. Result
                            </button>
                        </div>
                    </div>
                </div>

                {/* STEP 1: Clean Live Voice-First Prompt Card */}
                {step === 1 ? (
                    <section className="dashboard-panel p-4 sm:p-5">
                        <form onSubmit={handleGenerateNow} className="space-y-3.5">
                            <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                    <h2 className="truncate text-sm font-extrabold text-[var(--ink)] sm:text-base">
                                        {detectedBizLabel ? detectedBizLabel : "Speak or type your idea"}
                                    </h2>
                                </div>
                                <button
                                    type="button"
                                    disabled={transcribing || generating}
                                    onClick={() => toggleVoiceFor("prompt")}
                                    className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-extrabold transition shadow-sm ${
                                        voiceTarget === "prompt"
                                            ? "animate-pulse bg-red-600 text-white"
                                            : "bg-[linear-gradient(135deg,#1b4fd8,#3b72f6)] text-white hover:opacity-95"
                                    }`}
                                >
                                    {transcribing && activeTargetRef.current === "prompt" ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : voiceTarget === "prompt" ? (
                                        <Square className="h-3.5 w-3.5 fill-current" />
                                    ) : (
                                        <Mic className="h-4 w-4" />
                                    )}
                                    {transcribing && activeTargetRef.current === "prompt"
                                        ? "Finalizing..."
                                        : voiceTarget === "prompt"
                                            ? `Stop (${recordSec}s)`
                                            : "Speak (Live)"}
                                </button>
                            </div>

                            {/* Live Listening Indicator directly above input so user ALWAYS sees live voice recognition */}
                            {voiceTarget === "prompt" ? (
                                <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
                                    <span className="h-2.5 w-2.5 shrink-0 animate-ping rounded-full bg-red-600" />
                                    <span className="truncate">
                                        {voiceModeLabel || "Listening live"} ({recordSec}s)…
                                        {liveInterim ? ` “${liveInterim}”` : " speak now — words print live below"}
                                    </span>
                                </div>
                            ) : null}

                            <textarea
                                ref={promptInputRef}
                                rows={3}
                                value={prompt}
                                onChange={(e) => setPrompt(e.target.value)}
                                placeholder='Tap Speak or type — e.g. "Meri chicken ki shop hai, mujhe AI video banakar do"'
                                className={`form-field text-sm leading-6 ${
                                    voiceTarget === "prompt" ? "border-red-400 ring-2 ring-red-200" : ""
                                }`}
                            />

                            {/* 3 Short Personalized Chips */}
                            <div className="flex flex-wrap gap-1.5">
                                {quickChips.map((chip) => (
                                    <button
                                        key={chip.label}
                                        type="button"
                                        onClick={() => setPrompt(chip.prompt)}
                                        className="cursor-pointer rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold text-[var(--ink3)] transition hover:border-blue-400 hover:bg-[var(--accent-light)]"
                                    >
                                        + {chip.label}
                                    </button>
                                ))}
                            </div>

                            {/* Compact Selectors */}
                            <div className="grid gap-2.5 sm:grid-cols-3">
                                <div>
                                    <p className="mb-1 text-[10px] font-extrabold uppercase tracking-wider text-[var(--muted)]">Create</p>
                                    <div className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1">
                                        {[
                                            { id: "both", label: "Both" },
                                            { id: "reel", label: "Video" },
                                            { id: "pamphlet", label: "Poster" },
                                        ].map((o) => (
                                            <button
                                                key={o.id}
                                                type="button"
                                                onClick={() => setOutputType(o.id)}
                                                className={`cursor-pointer rounded-lg py-1.5 text-xs font-extrabold transition ${
                                                    outputType === o.id
                                                        ? "bg-[var(--accent)] text-white shadow-sm"
                                                        : "text-[var(--mid)]"
                                                }`}
                                            >
                                                {o.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div>
                                    <p className="mb-1 text-[10px] font-extrabold uppercase tracking-wider text-[var(--muted)]">Video Style</p>
                                    <div className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1">
                                        {[
                                            { id: "avatar", label: "AI Avatar" },
                                            { id: "motion", label: "Graphics" },
                                        ].map((v) => (
                                            <button
                                                key={v.id}
                                                type="button"
                                                onClick={() => setVisualStyle(v.id)}
                                                className={`cursor-pointer rounded-lg py-1.5 text-xs font-extrabold transition ${
                                                    visualStyle === v.id
                                                        ? "bg-[var(--accent)] text-white shadow-sm"
                                                        : "text-[var(--mid)]"
                                                }`}
                                            >
                                                {v.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div>
                                    <p className="mb-1 text-[10px] font-extrabold uppercase tracking-wider text-[var(--muted)]">Language</p>
                                    <div className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1">
                                        {["Hinglish", "English", "Hindi"].map((lang) => (
                                            <button
                                                key={lang}
                                                type="button"
                                                onClick={() => setLanguage(lang)}
                                                className={`cursor-pointer rounded-lg py-1.5 text-xs font-extrabold transition ${
                                                    language === lang
                                                        ? "bg-[var(--accent)] text-white shadow-sm"
                                                        : "text-[var(--mid)]"
                                                }`}
                                            >
                                                {lang}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            {/* Optional Collapsible Drawer */}
                            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
                                <button
                                    type="button"
                                    onClick={() => setShowCustomize((v) => !v)}
                                    className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-xs font-bold text-[var(--ink)]"
                                >
                                    <span className="flex items-center gap-2 truncate">
                                        <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                                        <span className="truncate">
                                            Voice: <strong>{VOICE_OPTIONS.find((v) => v.id === voice)?.label || "Elizabeth"}</strong>
                                            {brand.shopName ? ` · ${brand.shopName}` : " · Add Brand / Contact"}
                                        </span>
                                    </span>
                                    {showCustomize ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
                                </button>

                                {showCustomize ? (
                                    <div className="space-y-3 border-t border-[var(--border)] p-3.5">
                                        <div className="grid gap-2.5 sm:grid-cols-2">
                                            <input
                                                className="form-field py-2 text-xs"
                                                value={brand.shopName}
                                                onChange={(e) => setBrand((p) => ({ ...p, shopName: e.target.value }))}
                                                placeholder="Shop / Creator Name"
                                            />
                                            <input
                                                className="form-field py-2 text-xs"
                                                value={brand.whatsapp || brand.phone}
                                                onChange={(e) => setBrand((p) => ({ ...p, whatsapp: e.target.value, phone: e.target.value }))}
                                                placeholder="WhatsApp / @Handle"
                                            />
                                            <input
                                                className="form-field py-2 text-xs"
                                                value={brand.website}
                                                onChange={(e) => setBrand((p) => ({ ...p, website: e.target.value }))}
                                                placeholder="Website (Optional)"
                                            />
                                            <input
                                                className="form-field py-2 text-xs"
                                                value={brand.address}
                                                onChange={(e) => setBrand((p) => ({ ...p, address: e.target.value }))}
                                                placeholder="Address / City (Optional)"
                                            />
                                        </div>

                                        {outputType !== "pamphlet" ? (
                                            <div>
                                                <div className="mb-1.5 flex items-center justify-between">
                                                    <span className="text-[11px] font-bold text-[var(--mid)]">Voiceover (Default: Elizabeth)</span>
                                                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-bold text-[var(--ink)]">
                                                        <input
                                                            type="checkbox"
                                                            checked={includeVoiceover}
                                                            onChange={(e) => setIncludeVoiceover(e.target.checked)}
                                                        />
                                                        <Volume2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                                                        Audio On
                                                    </label>
                                                </div>
                                                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                                                    {VOICE_OPTIONS.map((v) => (
                                                        <button
                                                            key={v.id}
                                                            type="button"
                                                            onClick={() => setVoice(v.id)}
                                                            className={`cursor-pointer rounded-xl border px-2 py-1.5 text-left transition ${
                                                                voice === v.id
                                                                    ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                                                                    : "border-[var(--border)] bg-[var(--white)] text-[var(--ink)]"
                                                            }`}
                                                        >
                                                            <span className="block text-[11px] font-extrabold">{v.label}</span>
                                                            <span className={`block text-[9px] ${voice === v.id ? "text-blue-100" : "text-[var(--mid)]"}`}>{v.tag}</span>
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        ) : null}

                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex flex-wrap gap-1.5">
                                                {Object.values(PROMPT_THEMES).map((th) => (
                                                    <button
                                                        key={th.id}
                                                        type="button"
                                                        onClick={() => {
                                                            setThemeId(th.id);
                                                            setUserPickedTheme(true);
                                                        }}
                                                        className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-bold ${
                                                            themeId === th.id
                                                                ? "bg-[var(--accent)] text-white"
                                                                : "border border-[var(--border)] bg-[var(--white)] text-[var(--ink)]"
                                                        }`}
                                                    >
                                                        {th.label}
                                                    </button>
                                                ))}
                                            </div>
                                            <div>
                                                <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
                                                <button
                                                    type="button"
                                                    onClick={() => logoInputRef.current?.click()}
                                                    className="btn-secondary btn-sm rounded-full px-3 text-[11px]"
                                                >
                                                    <Upload className="h-3 w-3" />
                                                    {brand.logoDataUrl ? "Logo Added ✓" : "Upload Logo"}
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                ) : null}
                            </div>

                            {generating ? (
                                <div className="rounded-2xl border border-blue-200 bg-[var(--accent-light)] p-3.5">
                                    <div className="flex items-center justify-between text-xs font-extrabold text-[var(--accent)]">
                                        <span className="flex items-center gap-2">
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                            {genStatus || "Generating..."}
                                        </span>
                                        {reelProgress > 0 ? <span>{reelProgress}%</span> : null}
                                    </div>
                                    {reelProgress > 0 ? (
                                        <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/70">
                                            <div
                                                className="h-full rounded-full bg-[linear-gradient(90deg,#1b4fd8,#38bdf8)] transition-all"
                                                style={{ width: `${reelProgress}%` }}
                                            />
                                        </div>
                                    ) : null}
                                </div>
                            ) : null}

                            <button
                                type="submit"
                                disabled={generating || transcribing || !hasEnoughCredits}
                                className="btn-liquid w-full justify-center py-3.5 text-sm font-extrabold disabled:opacity-50"
                            >
                                {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                                {generating
                                    ? "Generating..."
                                    : !hasEnoughCredits
                                        ? "Credits Used — Buy Credits"
                                        : usage?.unlimited
                                            ? "Generate Now"
                                            : `Generate Now (${selectedCreditCost} ${selectedCreditCost === 1 ? "Credit" : "Credits"})`}
                            </button>
                        </form>
                    </section>
                ) : null}

                {/* STEP 2: Ready Poster & AI Avatar Video + VOICE REVISION STUDIO */}
                {step === 2 ? (
                    <div className="space-y-4">
                        {/* VOICE & TEXT REVISION CARD (Edit Avatar, Look & Feel, Remove/Change Anything!) */}
                        <section className="dashboard-panel border-2 border-blue-200/80 p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="min-w-0">
                                    <h3 className="text-sm font-extrabold text-[var(--ink)]">
                                        Edit Video or Poster with Voice
                                    </h3>
                                    <p className="text-[11px] text-[var(--mid)]">
                                        Say e.g. <em>&ldquo;Is video me avatar badaldo&rdquo;</em> · Text/color edits are free · Avatar/voice regen = 1 cr
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    disabled={revising || transcribing}
                                    onClick={() => toggleVoiceFor("edit")}
                                    className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-extrabold transition shadow-sm ${
                                        voiceTarget === "edit"
                                            ? "animate-pulse bg-red-600 text-white"
                                            : "bg-[linear-gradient(135deg,#1b4fd8,#3b72f6)] text-white"
                                    }`}
                                >
                                    {transcribing && activeTargetRef.current === "edit" ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : voiceTarget === "edit" ? (
                                        <Square className="h-3 w-3 fill-current" />
                                    ) : (
                                        <Mic className="h-3.5 w-3.5" />
                                    )}
                                    {voiceTarget === "edit" ? `Stop (${recordSec}s)` : "Speak Edit"}
                                </button>
                            </div>

                            {voiceTarget === "edit" ? (
                                <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
                                    <span className="h-2.5 w-2.5 shrink-0 animate-ping rounded-full bg-red-600" />
                                    <span className="truncate">
                                        {voiceModeLabel || "Listening live"} ({recordSec}s)…
                                        {liveInterim ? ` “${liveInterim}”` : " tell ORVA what to change"}
                                    </span>
                                </div>
                            ) : null}

                            <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                                <input
                                    ref={editInputRef}
                                    type="text"
                                    value={editInstruction}
                                    onChange={(e) => setEditInstruction(e.target.value)}
                                    placeholder='e.g. "Is video me avatar badaldo" or "Make theme royal blue"'
                                    className={`form-field flex-1 py-2.5 text-xs sm:text-sm ${
                                        voiceTarget === "edit" ? "border-red-400 ring-2 ring-red-200" : ""
                                    }`}
                                />
                                <button
                                    type="button"
                                    disabled={revising || transcribing || !editInstruction.trim()}
                                    onClick={() => handleVoiceRevision()}
                                    className="btn-liquid shrink-0 justify-center px-5 py-2.5 text-xs font-extrabold disabled:opacity-50"
                                >
                                    {revising ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                                    {revising ? "Updating..." : "Apply Edit"}
                                </button>
                            </div>

                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                                {QUICK_EDIT_CHIPS.map((c) => (
                                    <button
                                        key={c.label}
                                        type="button"
                                        disabled={revising}
                                        onClick={() => {
                                            setEditInstruction(c.instruction);
                                            handleVoiceRevision(c.instruction);
                                        }}
                                        className="cursor-pointer rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-bold text-[var(--ink3)] transition hover:border-blue-400 hover:bg-[var(--accent-light)] disabled:opacity-50"
                                    >
                                        {c.label}
                                    </button>
                                ))}
                            </div>

                            {revising ? (
                                <div className="mt-3 rounded-xl border border-blue-200 bg-[var(--accent-light)] p-3">
                                    <div className="flex items-center justify-between text-xs font-extrabold text-[var(--accent)]">
                                        <span className="flex items-center gap-2">
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                            {genStatus || "Updating your creative..."}
                                        </span>
                                        {reelProgress > 0 ? <span>{reelProgress}%</span> : null}
                                    </div>
                                    {reelProgress > 0 ? (
                                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/70">
                                            <div
                                                className="h-full rounded-full bg-[linear-gradient(90deg,#1b4fd8,#38bdf8)] transition-all"
                                                style={{ width: `${reelProgress}%` }}
                                            />
                                        </div>
                                    ) : null}
                                </div>
                            ) : null}
                        </section>

                        <div className="grid gap-4 lg:grid-cols-2">
                            {pamphletPreviewUrl ? (
                                <section className="dashboard-panel flex flex-col p-4">
                                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            <ImageIcon className="h-4 w-4 text-[var(--accent)]" />
                                            <h2 className="text-sm font-extrabold text-[var(--ink)] sm:text-base">
                                                Poster · <span className="text-xs font-semibold text-[var(--mid)]">{currentLayoutLabel}</span>
                                            </h2>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={cyclePosterDesign}
                                                className="btn-secondary btn-sm rounded-full px-3 text-xs"
                                                title="Try another poster layout template for free"
                                            >
                                                <LayoutTemplate className="h-3 w-3" />
                                                Switch Design
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setEditingPamphlet((v) => !v)}
                                                className="btn-secondary btn-sm rounded-full px-3 text-xs"
                                            >
                                                <Pencil className="h-3 w-3" />
                                                {editingPamphlet ? "Done" : "Edit"}
                                            </button>
                                        </div>
                                    </div>

                                    {editingPamphlet && pamphletData ? (
                                        <div className="mb-3 grid gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 text-xs">
                                            <input
                                                className="form-field py-1.5 text-xs"
                                                value={pamphletData.topHeadline || ""}
                                                onChange={(e) => setPamphletData((p) => ({ ...p, topHeadline: e.target.value }))}
                                                placeholder="Headline"
                                            />
                                            <input
                                                className="form-field py-1.5 text-xs"
                                                value={pamphletData.offerBanner || ""}
                                                onChange={(e) => setPamphletData((p) => ({ ...p, offerBanner: e.target.value }))}
                                                placeholder="Offer Banner (clear to remove)"
                                            />
                                            <div className="grid grid-cols-2 gap-1.5">
                                                <input
                                                    className="form-field py-1.5 text-xs"
                                                    value={brand.shopName}
                                                    onChange={(e) => setBrand((p) => ({ ...p, shopName: e.target.value }))}
                                                    placeholder="Business / Creator Name"
                                                />
                                                <input
                                                    className="form-field py-1.5 text-xs"
                                                    value={brand.whatsapp || brand.phone}
                                                    onChange={(e) => setBrand((p) => ({ ...p, whatsapp: e.target.value, phone: e.target.value }))}
                                                    placeholder="WhatsApp / @Handle"
                                                />
                                            </div>
                                            <div className="flex flex-wrap gap-1 pt-1">
                                                {Object.values(PROMPT_THEMES).map((th) => (
                                                    <button
                                                        key={th.id}
                                                        type="button"
                                                        onClick={() => setThemeId(th.id)}
                                                        className={`cursor-pointer rounded-full px-2.5 py-1 text-[10px] font-bold ${
                                                            themeId === th.id ? "bg-[var(--accent)] text-white" : "bg-[var(--white)] text-[var(--ink)]"
                                                        }`}
                                                    >
                                                        {th.label}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    ) : null}

                                    <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-slate-100">
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img src={pamphletPreviewUrl} alt="Generated AI Poster" className="w-full object-contain" />
                                    </div>

                                    <div className="mt-3.5 space-y-2">
                                        <div className="grid grid-cols-2 gap-2">
                                            <button type="button" onClick={downloadPamphlet} className="btn-secondary justify-center py-2.5 text-xs font-extrabold">
                                                <Download className="h-4 w-4" />
                                                Save to Device
                                            </button>
                                            <button type="button" disabled={savingProduct} onClick={handleSavePamphletToProducts} className="btn-primary justify-center py-2.5 text-xs font-extrabold">
                                                {savingProduct ? <Loader2 className="h-4 w-4 animate-spin" /> : savedProduct ? <CheckCircle2 className="h-4 w-4" /> : <Check className="h-4 w-4" />}
                                                {savingProduct ? "Saving..." : savedProduct ? "In Products ✓" : "Save to Products"}
                                            </button>
                                        </div>
                                        <div className="grid grid-cols-2 gap-2">
                                            <button type="button" disabled={Boolean(publishingChannel)} onClick={() => handlePublishPamphlet("instagram")} className="btn-secondary justify-center py-2 text-xs font-bold">
                                                {publishingChannel === "pamphlet-instagram" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                                                Post Instagram
                                            </button>
                                            <button type="button" disabled={Boolean(publishingChannel)} onClick={() => handlePublishPamphlet("facebook")} className="btn-secondary justify-center py-2 text-xs font-bold">
                                                {publishingChannel === "pamphlet-facebook" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                                                Post Facebook
                                            </button>
                                        </div>
                                    </div>
                                </section>
                            ) : null}

                            {reelVideoUrl ? (
                                <section className="dashboard-panel flex flex-col p-4">
                                    <div className="mb-3 flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            {visualStyle === "avatar" ? <UserRound className="h-4 w-4 text-[var(--accent)]" /> : <Film className="h-4 w-4 text-[var(--accent)]" />}
                                            <h2 className="text-sm font-extrabold text-[var(--ink)] sm:text-base">
                                                {visualStyle === "avatar" ? "AI Avatar Marketing Video" : "Animated Video Reel"}
                                            </h2>
                                        </div>
                                    </div>

                                    <div className="mx-auto aspect-[9/16] w-full max-w-[290px] overflow-hidden rounded-3xl border border-[var(--border)] bg-slate-950 shadow-xl">
                                        <video key={reelVideoUrl} src={reelVideoUrl} controls playsInline className="h-full w-full object-cover" />
                                    </div>

                                    <div className="mt-3.5 space-y-2">
                                        <div className="grid grid-cols-2 gap-2">
                                            <button type="button" disabled={downloadingReel} onClick={downloadReel} className="btn-secondary justify-center py-2.5 text-xs font-extrabold">
                                                {downloadingReel ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                                                {downloadingReel ? "Saving..." : "Save to Device"}
                                            </button>
                                            <button type="button" disabled={savingReel} onClick={handleSaveReelToLibrary} className="btn-primary justify-center py-2.5 text-xs font-extrabold">
                                                {savingReel ? <Loader2 className="h-4 w-4 animate-spin" /> : savedReel ? <CheckCircle2 className="h-4 w-4" /> : <Check className="h-4 w-4" />}
                                                {savingReel ? "Saving..." : savedReel ? "In Reels ✓" : "Save to Reels"}
                                            </button>
                                        </div>
                                        <div className="grid grid-cols-2 gap-2">
                                            <button type="button" disabled={Boolean(publishingChannel)} onClick={() => handlePublishReel("instagram")} className="btn-secondary justify-center py-2 text-xs font-bold">
                                                {publishingChannel === "reel-instagram" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                                                Publish IG Reel
                                            </button>
                                            <button type="button" disabled={Boolean(publishingChannel)} onClick={() => handlePublishReel("facebook")} className="btn-secondary justify-center py-2 text-xs font-bold">
                                                {publishingChannel === "reel-facebook" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                                                Publish FB Reel
                                            </button>
                                        </div>
                                    </div>
                                </section>
                            ) : null}
                        </div>

                        {/* Compact Caption & Share Bar */}
                        <section className="dashboard-panel p-4">
                            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--mid)]">Caption &amp; Share</h3>
                                <div className="flex flex-wrap gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            navigator.clipboard?.writeText(socialCaption);
                                            setCopiedCaption(true);
                                            setTimeout(() => setCopiedCaption(false), 2000);
                                        }}
                                        className="btn-secondary btn-sm rounded-full px-3 text-xs"
                                    >
                                        <Copy className="h-3 w-3" />
                                        {copiedCaption ? "Copied!" : "Copy"}
                                    </button>
                                    <button type="button" onClick={shareToWhatsApp} className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-800">
                                        <MessageCircle className="h-3.5 w-3.5" />
                                        WhatsApp
                                    </button>
                                    <button type="button" onClick={shareToTelegram} className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-3 text-xs font-bold text-sky-800">
                                        <Send className="h-3.5 w-3.5" />
                                        Telegram
                                    </button>
                                </div>
                            </div>
                            <textarea
                                rows={3}
                                value={socialCaption}
                                onChange={(e) => setSocialCaption(e.target.value)}
                                className="form-field bg-[var(--white)] text-xs leading-5 text-[var(--ink)]"
                            />
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                                <button type="button" onClick={() => setStep(1)} className="btn-secondary btn-sm rounded-full px-4 text-xs">
                                    <RefreshCw className="h-3.5 w-3.5" />
                                    Create Another
                                </button>
                                <div className="flex gap-2">
                                    <Link href="/dashboard/products" className="btn-ghost btn-sm rounded-full text-xs">Products →</Link>
                                    <Link href="/dashboard/reel-studio" className="btn-ghost btn-sm rounded-full text-xs">Reels →</Link>
                                </div>
                            </div>
                        </section>
                    </div>
                ) : null}
            </DashboardShell>
        </AuthGate>
    );
}
