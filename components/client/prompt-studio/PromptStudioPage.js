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
import { PROMPT_THEMES, renderExplainerReelBlob, renderPamphletToDataUrl } from "./promptRenderers";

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

export function PromptStudioPage() {
    const [step, setStep] = useState(1); // 1 = Speak/Type & Generate, 2 = Ready Results (Save & Share)
    const [prompt, setPrompt] = useState("");
    const [quickChips, setQuickChips] = useState(DEFAULT_CHIPS);
    const [detectedBizLabel, setDetectedBizLabel] = useState("");

    // Compact options (defaulted smartly so 1-tap creation works immediately)
    const [outputType, setOutputType] = useState("both"); // "both" | "reel" | "pamphlet"
    const [visualStyle, setVisualStyle] = useState("avatar"); // "avatar" | "motion"
    const [language, setLanguage] = useState("Hinglish"); // "Hinglish" | "English" | "Hindi"
    const [voice, setVoice] = useState("elizabeth"); // Calm female Elizabeth default
    const [themeId, setThemeId] = useState("vibrant_green");
    const [includeVoiceover, setIncludeVoiceover] = useState(true);
    const [showCustomize, setShowCustomize] = useState(false);

    // Voice Microphone recording state (OpenAI Whisper multilingual transcription)
    const [recording, setRecording] = useState(false);
    const [recordSec, setRecordSec] = useState(0);
    const [transcribing, setTranscribing] = useState(false);
    const mediaRecorderRef = useRef(null);
    const audioChunksRef = useRef([]);
    const recordTimerRef = useRef(null);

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
            if (recordTimerRef.current) clearInterval(recordTimerRef.current);
        };
    }, []);

    // Live re-render pamphlet canvas when user edits theme, brand footer, or flyer text
    useEffect(() => {
        let cancelled = false;
        if (!pamphletData) return;
        renderPamphletToDataUrl(pamphletData, brand, themeId).then((url) => {
            if (!cancelled) setPamphletPreviewUrl(url);
        });
        return () => {
            cancelled = true;
        };
    }, [pamphletData, brand, themeId]);

    function handleLogoUpload(e) {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => setBrand((prev) => ({ ...prev, logoDataUrl: String(reader.result || "") }));
        reader.readAsDataURL(file);
    }

    async function toggleVoiceRecording() {
        if (recording) {
            try {
                mediaRecorderRef.current?.stop();
            } catch {}
            return;
        }

        setMessage({ type: "", text: "" });
        if (!navigator?.mediaDevices?.getUserMedia) {
            setMessage({ type: "error", text: "Microphone access is not available in this browser. Please type your idea instead." });
            return;
        }

        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const mimeCandidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
            const mimeType = mimeCandidates.find((m) => window.MediaRecorder?.isTypeSupported?.(m)) || "";
            const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
            audioChunksRef.current = [];
            mediaRecorderRef.current = recorder;

            recorder.ondataavailable = (e) => {
                if (e.data && e.data.size > 0) audioChunksRef.current.push(e.data);
            };

            recorder.onstop = async () => {
                stream.getTracks().forEach((t) => t.stop());
                if (recordTimerRef.current) {
                    clearInterval(recordTimerRef.current);
                    recordTimerRef.current = null;
                }
                setRecording(false);
                setRecordSec(0);

                const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || "audio/webm" });
                if (blob.size < 400) return;

                setTranscribing(true);
                try {
                    const token = await getAuthToken();
                    const ext = (recorder.mimeType || "").includes("mp4") ? "m4a" : "webm";
                    const form = new FormData();
                    form.append("audio", blob, `voice.${ext}`);
                    const res = await fetch("/api/prompt-studio/transcribe", {
                        method: "POST",
                        headers: { Authorization: `Bearer ${token}` },
                        body: form,
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok || !data?.text) {
                        throw new Error(data?.error || "Could not understand your voice. Please try again.");
                    }
                    setPrompt((prev) => (prev.trim() ? `${prev.trim()} ${data.text}` : data.text));
                    if (data.suggestedLanguage) setLanguage(data.suggestedLanguage);
                    setMessage({ type: "success", text: "Voice captured! Tap Generate Now when ready." });
                } catch (err) {
                    setMessage({ type: "error", text: err?.message || "Voice input failed." });
                } finally {
                    setTranscribing(false);
                }
            };

            recorder.start();
            setRecording(true);
            setRecordSec(0);
            recordTimerRef.current = setInterval(() => {
                setRecordSec((s) => {
                    if (s >= 45) {
                        try {
                            recorder.stop();
                        } catch {}
                        return s;
                    }
                    return s + 1;
                });
            }, 1000);
        } catch {
            setMessage({ type: "error", text: "Please allow microphone permission to speak your idea." });
        }
    }

    async function handleGenerateNow(e) {
        e?.preventDefault?.();
        if (!prompt.trim() || prompt.trim().length < 4) {
            setMessage({ type: "error", text: "Tap the Mic to speak or type a short idea first." });
            return;
        }
        if (!hasEnoughCredits) {
            setMessage({ type: "error", text: "Not enough AI Studio credits left. Contact ORVA Admin to add credits." });
            return;
        }

        setGenerating(true);
        setReelProgress(0);
        setSavedProduct(null);
        setSavedReel(null);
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
                    theme: themeId,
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
                const previewUrl = await renderPamphletToDataUrl(data.pamphlet, brand, themeId);
                setPamphletPreviewUrl(previewUrl);
            } else {
                setPamphletData(null);
                setPamphletPreviewUrl("");
            }

            if (data.reel) {
                setReelData(data.reel);
                setGenStatus("Rendering your animated video with voiceover...");
                const rendered = await renderExplainerReelBlob(data.reel, brand, themeId, setReelProgress);
                setReelBlob(rendered.blob);
                setReelMime(rendered.mimeType);
                setReelVideoUrl(URL.createObjectURL(rendered.blob));
            } else {
                setReelData(null);
                setReelBlob(null);
                setReelVideoUrl("");
            }

            setStep(2);
            setMessage({ type: "success", text: "Done! Save to your phone or publish in 1 tap." });
        } catch (err) {
            setMessage({ type: "error", text: err?.message || "Could not complete generation." });
        } finally {
            setGenerating(false);
            setGenStatus("");
        }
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

                {/* STEP 1: Clean Voice-First Prompt Card (Everything fits above the fold!) */}
                {step === 1 ? (
                    <section className="dashboard-panel p-4 sm:p-5">
                        <form onSubmit={handleGenerateNow} className="space-y-3.5">
                            {/* Compact Top Row: Business Context + Big Voice Mic Button */}
                            <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                    <h2 className="truncate text-sm font-extrabold text-[var(--ink)] sm:text-base">
                                        {detectedBizLabel ? detectedBizLabel : "Speak or type your idea"}
                                    </h2>
                                </div>
                                <button
                                    type="button"
                                    disabled={transcribing || generating}
                                    onClick={toggleVoiceRecording}
                                    className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-extrabold transition shadow-sm ${
                                        recording
                                            ? "animate-pulse bg-red-600 text-white"
                                            : "bg-[linear-gradient(135deg,#1b4fd8,#3b72f6)] text-white hover:opacity-95"
                                    }`}
                                >
                                    {transcribing ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : recording ? (
                                        <Square className="h-3.5 w-3.5 fill-current" />
                                    ) : (
                                        <Mic className="h-4 w-4" />
                                    )}
                                    {transcribing
                                        ? "Listening..."
                                        : recording
                                            ? `Stop (${recordSec}s)`
                                            : "Speak (Any Language)"}
                                </button>
                            </div>

                            {/* Direct Prompt Input */}
                            <textarea
                                rows={3}
                                value={prompt}
                                onChange={(e) => setPrompt(e.target.value)}
                                placeholder='Speak or type in any language — e.g. "Meri chicken ki shop hai, mujhe AI video banakar do"'
                                className="form-field text-sm leading-6"
                            />

                            {/* 3 Short Personalized 1-Tap Chips */}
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

                            {/* Clean Compact Selectors: What to Make + Visual Style + Language */}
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

                            {/* Optional Collapsible Drawer for Brand Name, Contact, Voice & Theme */}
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
                                                placeholder="Shop / Creator Name (e.g. Fresh Chicken Hub)"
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
                                                        onClick={() => setThemeId(th.id)}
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

                {/* STEP 2: Ready Poster & AI Avatar Video */}
                {step === 2 ? (
                    <div className="space-y-4">
                        <div className="grid gap-4 lg:grid-cols-2">
                            {pamphletPreviewUrl ? (
                                <section className="dashboard-panel flex flex-col p-4">
                                    <div className="mb-3 flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            <ImageIcon className="h-4 w-4 text-[var(--accent)]" />
                                            <h2 className="text-sm font-extrabold text-[var(--ink)] sm:text-base">Branded Poster</h2>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setEditingPamphlet((v) => !v)}
                                            className="btn-secondary btn-sm rounded-full px-3 text-xs"
                                        >
                                            <Pencil className="h-3 w-3" />
                                            {editingPamphlet ? "Done" : "Edit Text"}
                                        </button>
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
                                                placeholder="Offer Banner"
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
                                        <video src={reelVideoUrl} controls playsInline className="h-full w-full object-cover" />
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
