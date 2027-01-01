"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
    ArrowLeft,
    ArrowRight,
    Check,
    CheckCircle2,
    Copy,
    Download,
    Film,
    Image as ImageIcon,
    Loader2,
    MessageCircle,
    Pencil,
    RefreshCw,
    Send,
    Sparkles,
    Upload,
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
    { id: "sage", label: "Calm & Pleasant", tag: "Female · Recommended" },
    { id: "shimmer", label: "Soft & Warm", tag: "Female" },
    { id: "nova", label: "Friendly & Clear", tag: "Female" },
    { id: "alloy", label: "Smooth & Neutral", tag: "Balanced" },
    { id: "echo", label: "Calm & Gentle", tag: "Male" },
    { id: "onyx", label: "Deep & Warm", tag: "Male" },
];

const CREATOR_PROMPTS = [
    {
        tag: "Viral Explainer Reel",
        text: "Content creator reel: 3 simple morning habits that double your focus and daily energy — punchy Hinglish explainer with 3 actionable steps and Follow for more CTA",
    },
    {
        tag: "Tech / AI Tips",
        text: "Content creator educational post & reel: Top 3 free AI tools every student, creator, and freelancer should use to save 10 hours a week",
    },
    {
        tag: "Myth vs Reality",
        text: "Instagram growth creator reel: Biggest myth about growing from 0 to 10K followers — and the 3-step consistent posting formula that actually works",
    },
    {
        tag: "Brand Collab / Media Kit",
        text: "Content creator collaboration poster & promo reel: Lifestyle & tech creator open for brand sponsorships, product reviews, and Instagram reels — DM for collab rates",
    },
];

const BUSINESS_PROMPTS = [
    {
        tag: "Boutique & Fashion",
        text: "Ethnic & designer boutique in Hyderabad — festive kurtis, bridal lehengas, custom stitching, and new weekend collection offer",
    },
    {
        tag: "Fitness & Wellness",
        text: "Fitness & weight-loss coach — morning workouts, personalized home diet plan, 10-day weight loss challenge",
    },
    {
        tag: "Clinic & Healthcare",
        text: "Dental & smile care clinic — painless root canal, teeth whitening, free checkup camp this week",
    },
    {
        tag: "Travel & Bakery",
        text: "Umrah & Hajj travel agency — 15-day economy & 5-star packages with visa, flights & hotel near Haram",
    },
];

function dataUrlToFile(dataUrl, filename) {
    const arr = dataUrl.split(",");
    const mime = (arr[0].match(/:(.*?);/) || [])[1] || "image/png";
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) u8arr[n] = bstr.charCodeAt(n);
    return new File([u8arr], filename, { type: mime });
}

export function PromptStudioPage() {
    const [stage, setStage] = useState(1); // 1 = Idea Prompt, 2 = AI Questions & Consent, 3 = Result & Save/Publish
    const [templateTab, setTemplateTab] = useState("creator"); // "creator" | "business"
    const [prompt, setPrompt] = useState("");
    const [planning, setPlanning] = useState(false);
    const [generating, setGenerating] = useState(false);
    const [genStatus, setGenStatus] = useState("");
    const [reelProgress, setReelProgress] = useState(0);
    const [message, setMessage] = useState({ type: "", text: "" });

    // User's Business Profile auto-loaded from Google Storefront Settings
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

    // Stage 2: AI Clarification Plan + User Consent Choices
    const [plan, setPlan] = useState(null);
    const [outputType, setOutputType] = useState("both"); // "both" | "pamphlet" | "reel"
    const [language, setLanguage] = useState("Hinglish"); // "Hinglish" | "English" | "Hindi"
    const [voice, setVoice] = useState("sage"); // Calm & pleasant default voice
    const [themeId, setThemeId] = useState("vibrant_green");
    const [offerText, setOfferText] = useState("");
    const [includeVoiceover, setIncludeVoiceover] = useState(true);
    const [answers, setAnswers] = useState({});

    // Stage 3: Generated Outputs
    const [pamphletData, setPamphletData] = useState(null);
    const [pamphletPreviewUrl, setPamphletPreviewUrl] = useState("");
    const [reelData, setReelData] = useState(null);
    const [reelVideoUrl, setReelVideoUrl] = useState("");
    const [reelBlob, setReelBlob] = useState(null);
    const [reelMime, setReelMime] = useState("video/webm");
    const [socialCaption, setSocialCaption] = useState("");
    const [editingPamphlet, setEditingPamphlet] = useState(false);
    const [copiedCaption, setCopiedCaption] = useState(false);

    // Save & Publish states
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
                if (usageRes?.ok) {
                    const usageData = await usageRes.json().catch(() => ({}));
                    if (usageData?.usage) setUsage(usageData.usage);
                }
                if (sfRes?.ok) {
                    const data = await sfRes.json().catch(() => ({}));
                    if (data?.storefront) {
                        const sf = data.storefront;
                        const cleanName = /^(orva partner store|orva software)$/i.test(String(sf.shopName || "").trim())
                            ? ""
                            : sf.shopName || "";
                        const shopWebsite = sf.slug ? `orva.digital/shop/${sf.slug}` : "";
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
            } catch {
                // ignore optional preload error
            }
        }
        loadInitial();
        return () => {
            active = false;
        };
    }, []);

    // Live re-render pamphlet canvas when user edits theme, brand footer, or pamphlet fields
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

    async function handleUnderstandIdea(e) {
        e?.preventDefault?.();
        if (!prompt.trim() || prompt.trim().length < 4) {
            setMessage({ type: "error", text: "Please describe your service, offer, or product idea in 1–2 lines first." });
            return;
        }
        setPlanning(true);
        setMessage({ type: "", text: "" });
        try {
            const token = await getAuthToken();
            const res = await fetch("/api/prompt-studio/plan", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({ prompt: prompt.trim(), businessInfo: brand }),
            });
            const data = await res.json();
            if (!res.ok || !data?.plan) {
                throw new Error(data?.error || "Could not analyze your idea.");
            }
            setPlan(data.plan);
            setOfferText(data.plan.suggestedOffer || "");
            const defaultAnswers = {};
            for (const q of data.plan.followUpQuestions || []) {
                if (q?.id && q?.options?.[0]) defaultAnswers[q.id] = q.options[0];
            }
            setAnswers(defaultAnswers);
            setStage(2);
        } catch (err) {
            setMessage({ type: "error", text: err?.message || "Could not prepare AI plan." });
        } finally {
            setPlanning(false);
        }
    }

    async function handleApproveAndGenerate() {
        setGenerating(true);
        setReelProgress(0);
        setSavedProduct(null);
        setSavedReel(null);
        setMessage({ type: "", text: "" });
        setGenStatus(
            outputType === "pamphlet"
                ? "Designing your pamphlet & custom vector artwork..."
                : "Writing script, generating custom 2D artwork & recording AI voiceover..."
        );

        try {
            const token = await getAuthToken();
            const res = await fetch("/api/prompt-studio/generate", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    prompt: prompt.trim(),
                    outputType,
                    language,
                    voice,
                    theme: themeId,
                    offer: offerText,
                    answers,
                    businessInfo: brand,
                    includeVoiceover,
                }),
            });
            const data = await res.json();
            if (data?.usage) {
                setUsage(data.usage);
            }
            if (!res.ok) {
                throw new Error(data?.error || "AI generation failed.");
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
                setGenStatus("Animating your 5-scene motion-graphics Reel with voiceover...");
                const rendered = await renderExplainerReelBlob(data.reel, brand, themeId, setReelProgress);
                setReelBlob(rendered.blob);
                setReelMime(rendered.mimeType);
                setReelVideoUrl(URL.createObjectURL(rendered.blob));
            } else {
                setReelData(null);
                setReelBlob(null);
                setReelVideoUrl("");
            }

            setStage(3);
            setMessage({
                type: "success",
                text: "Ready! Review your pamphlet & Reel below, save them directly to Products & Reels, or publish in 1 tap.",
            });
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
                .slice(0, 80) || "AI Marketing Pamphlet";

            const res = await fetch("/api/inventory", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    name: title,
                    product_name: title,
                    category: brand.category || plan?.businessType || "Services & Offers",
                    price: 0,
                    stock: 10,
                    status: "in_stock",
                    description: socialCaption || pamphletData?.subheadline || prompt,
                    notes: socialCaption || pamphletData?.subheadline || prompt,
                    image_url: pamphletPreviewUrl,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data?.error || "Could not save pamphlet to Products.");
            const created = data.product || data.products?.[0] || data;
            setSavedProduct(created);
            setMessage({
                type: "success",
                text: "Saved to Products! Now available in Products, Story Studio, Carousel Studio & your Google Shop.",
            });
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
                    hook_text: reelData?.title || plan?.suggestedHeadline || "ORVA AI Reel",
                    cta_text: brand.whatsapp || "DM to book",
                    music_style: "ai-voiceover",
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data?.error || "Could not save Reel to library.");
            setSavedReel({ ...data.reel, publicUrl: uploadedUrl });
            setMessage({
                type: "success",
                text: "Reel saved to your ORVA Reels library! Ready to publish to Instagram & Facebook.",
            });
            return { ...data.reel, publicUrl: uploadedUrl };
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
                text: `Pamphlet published live to ${channel === "instagram" ? "Instagram" : "Facebook Page"}!`,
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
                        name: reelData?.title || plan?.suggestedHeadline || "ORVA AI Reel",
                        reel_video_url: reelObj.publicUrl,
                        reel_hook: reelData?.scenes?.[0]?.headline || reelData?.title || "",
                        reel_caption: socialCaption,
                        reel_cta: brand.whatsapp || "DM to book",
                    },
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data?.error || `Could not publish Reel to ${channel}.`);
            setMessage({
                type: "success",
                text: `AI Explainer Reel published live to ${channel === "instagram" ? "Instagram Reels" : "Facebook Reels"}!`,
            });
        } catch (err) {
            setMessage({ type: "error", text: err?.message || `Reel publish to ${channel} failed.` });
        } finally {
            setPublishingChannel("");
        }
    }

    function downloadPamphlet() {
        if (!pamphletPreviewUrl) return;
        const filename = `orva-flyer-${Date.now()}.png`;
        const a = document.createElement("a");
        a.href = pamphletPreviewUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setMessage({ type: "success", text: "Flyer saved to your device Downloads folder!" });
    }

    async function downloadReel() {
        if (!reelVideoUrl && !reelBlob) return;
        const ext = reelMime.includes("mp4") ? "mp4" : "webm";
        const filename = `orva-explainer-reel-${Date.now()}.${ext}`;
        const isNativeAndroid = Boolean(typeof window !== "undefined" && window.Capacitor?.isNativePlatform?.());

        // Inside native Android WebView, blob: URLs cannot trigger DownloadManager directly.
        // Use the public HTTPS URL (uploading once if needed) so Android saves straight to Downloads/.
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
                    setMessage({ type: "success", text: "Downloading video to your phone's Downloads folder!" });
                    return;
                }
            } catch {
                // Fall through to standard blob download
            } finally {
                setDownloadingReel(false);
            }
        }

        // Standard browser download (Chrome, Safari, Edge)
        const a = document.createElement("a");
        a.href = reelVideoUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setMessage({ type: "success", text: "Video saved to your device!" });
    }

    function shareToWhatsApp() {
        const text = `${socialCaption || prompt}\n\n${brand.whatsapp ? `WhatsApp: ${brand.whatsapp}` : ""}`.trim();
        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
    }

    function shareToTelegram() {
        const url = "https://www.orva.digital";
        window.open(
            `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(socialCaption || prompt)}`,
            "_blank",
            "noopener,noreferrer"
        );
    }

    return (
        <AuthGate allowedRoles="client">
            <DashboardShell
                role="client"
                eyebrow="AI Prompt Studio"
                title="AI Prompt Studio"
                description="Type a short idea for any service or product — ORVA asks quick questions, creates branded Pamphlets & Animated Voiceover Reels, and saves them to Products & Reels."
            >
                <FeedbackMessage type={message.type} className="mb-4">{message.text}</FeedbackMessage>

                {/* AI Prompt Studio Credit Quota Bar */}
                {usage ? (
                    <div className={`mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-xs sm:text-sm ${
                        !usage.unlimited && usage.remainingCredits <= 0
                            ? "border-amber-300 bg-amber-50 text-amber-950"
                            : "border-[var(--border)] bg-[var(--white)] text-[var(--ink)]"
                    }`}>
                        <div className="min-w-0 flex-1">
                            <p className="font-extrabold">
                                {usage.unlimited ? (
                                    "Admin Demo Mode · Unlimited AI Credits"
                                ) : (
                                    <>
                                        AI Studio Credits:{" "}
                                        <span className={usage.remainingCredits > 0 ? "text-[var(--accent)]" : "text-amber-700"}>
                                            {usage.remainingCredits} left
                                        </span>
                                        <span className="font-medium text-[var(--mid)]">
                                            {" "}({usage.planLabel})
                                        </span>
                                    </>
                                )}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[var(--mid)]">
                                1 Flyer = 1 Credit · 1 Animated Video = 3 Credits · Both = 4 Credits
                            </p>
                        </div>
                        {!usage.unlimited && usage.remainingCredits <= 3 ? (
                            <a
                                href="https://wa.me/919281307982?text=Hi%20ORVA%20Admin%2C%20I%20would%20like%20to%20add%20more%20AI%20Prompt%20Studio%20credits%20to%20my%20account."
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700"
                            >
                                <MessageCircle className="h-3.5 w-3.5" />
                                Buy More Credits
                            </a>
                        ) : null}
                    </div>
                ) : null}

                {/* Clean 3-Step Bar */}
                <div className="mb-4 grid grid-cols-3 gap-1.5 rounded-2xl border border-[var(--border)] bg-[color:var(--liquid-glass)] p-1.5 shadow-sm backdrop-blur-xl sm:mb-6 sm:gap-3 sm:p-2">
                    {[
                        { num: 1, shortLabel: "Idea", label: "1. Share Idea" },
                        { num: 2, shortLabel: "Confirm", label: "2. AI Clarifies" },
                        { num: 3, shortLabel: "Publish", label: "3. Save & Publish" },
                    ].map((s) => {
                        const active = stage === s.num;
                        const done = stage > s.num;
                        return (
                            <button
                                key={s.num}
                                type="button"
                                onClick={() => {
                                    if (s.num === 1) setStage(1);
                                    if (s.num === 2 && plan) setStage(2);
                                    if (s.num === 3 && (pamphletPreviewUrl || reelVideoUrl)) setStage(3);
                                }}
                                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-1.5 py-2 text-[11px] font-bold transition sm:gap-2 sm:py-3 sm:text-sm ${
                                    active
                                        ? "bg-[linear-gradient(135deg,#1b4fd8,#3b72f6)] text-white shadow-md shadow-blue-600/25"
                                        : done
                                            ? "bg-[var(--success-bg)] text-[var(--success)]"
                                            : "text-[var(--mid)] hover:bg-[var(--surface)]"
                                }`}
                            >
                                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-black sm:h-6 sm:w-6 sm:text-xs ${active ? "bg-white/20 text-white" : done ? "bg-[var(--success)] text-white" : "bg-[var(--surface)] text-[var(--ink)]"}`}>
                                    {done ? <Check className="h-3 w-3" /> : s.num}
                                </span>
                                <span className="whitespace-nowrap sm:hidden">{s.shortLabel}</span>
                                <span className="hidden truncate sm:inline">{s.label}</span>
                            </button>
                        );
                    })}
                </div>

                {/* STAGE 1: Share Your Idea Prompt */}
                {stage === 1 ? (
                    <section className="dashboard-panel p-4 sm:p-6">
                        <div className="flex items-start gap-3">
                            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,#1b4fd8,#38bdf8)] text-white shadow-md">
                                <Wand2 className="h-5 w-5" />
                            </span>
                            <div>
                                <h2 className="text-base font-extrabold text-[var(--ink)] sm:text-xl">
                                    Type ANY idea — for Content Creators, Boutiques, Services &amp; Shops!
                                </h2>
                                <p className="mt-1 text-xs leading-5 text-[var(--mid)] sm:text-sm">
                                    Write anything in your own words (a viral reel topic, educational tips, brand collab, boutique offer, or service). ORVA asks 2 quick questions before creating your Infographic/Flyer &amp; Animated Voiceover Reel.
                                </p>
                            </div>
                        </div>

                        <form onSubmit={handleUnderstandIdea} className="mt-5 space-y-4">
                            <div>
                                <label className="field-label">Your topic, reel idea, service, or product (type anything freely)</label>
                                <textarea
                                    rows={4}
                                    value={prompt}
                                    onChange={(e) => setPrompt(e.target.value)}
                                    placeholder="Example: 3 simple habits to grow faster on Instagram in 2027... OR: Designer ethnic boutique in Hyderabad launching festive collection..."
                                    className="form-field text-sm leading-6"
                                />
                            </div>

                            <div>
                                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">
                                        Quick Starter Templates (or type anything above):
                                    </p>
                                    <div className="inline-flex rounded-full border border-[var(--border)] bg-[var(--surface)] p-0.5 text-xs font-bold">
                                        <button
                                            type="button"
                                            onClick={() => setTemplateTab("creator")}
                                            className={`cursor-pointer rounded-full px-3 py-1 transition ${
                                                templateTab === "creator"
                                                    ? "bg-[var(--accent)] text-white shadow-sm"
                                                    : "text-[var(--mid)] hover:text-[var(--ink)]"
                                            }`}
                                        >
                                            Content Creators
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setTemplateTab("business")}
                                            className={`cursor-pointer rounded-full px-3 py-1 transition ${
                                                templateTab === "business"
                                                    ? "bg-[var(--accent)] text-white shadow-sm"
                                                    : "text-[var(--mid)] hover:text-[var(--ink)]"
                                            }`}
                                        >
                                            Shops &amp; Services
                                        </button>
                                    </div>
                                </div>
                                <div className="grid gap-2 sm:grid-cols-2">
                                    {(templateTab === "creator" ? CREATOR_PROMPTS : BUSINESS_PROMPTS).map((ex) => (
                                        <button
                                            key={ex.tag}
                                            type="button"
                                            onClick={() => setPrompt(ex.text)}
                                            className="cursor-pointer rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-left transition hover:border-blue-400 hover:bg-[var(--accent-light)]"
                                        >
                                            <span className="block text-[10px] font-extrabold uppercase tracking-wider text-[var(--accent)]">
                                                {ex.tag}
                                            </span>
                                            <span className="mt-0.5 block text-xs font-medium text-[var(--ink3)]">
                                                {ex.text}
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
                                <p className="text-xs text-[var(--mid)]">
                                    Step 1 is 100% free — nothing is generated until you approve in Step 2.
                                </p>
                                <button type="submit" disabled={planning} className="btn-liquid px-6 py-3 text-sm">
                                    {planning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                                    {planning ? "AI is understanding your idea..." : "Plan My Pamphlet & Reel"}
                                    {!planning ? <ArrowRight className="h-4 w-4" /> : null}
                                </button>
                            </div>
                        </form>
                    </section>
                ) : null}

                {/* STAGE 2: AI Clarifying Questions & Explicit User Consent */}
                {stage === 2 && plan ? (
                    <section className="space-y-4">
                        {/* Conversational AI Bubble */}
                        <div className="dashboard-panel border-l-4 border-l-[var(--accent)] p-4 sm:p-5">
                            <div className="flex items-start gap-3">
                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-white">
                                    <Sparkles className="h-4 w-4" />
                                </span>
                                <div className="min-w-0 flex-1">
                                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--accent)]">
                                        ORVA AI Creative Director · {plan.businessType}
                                    </p>
                                    <p className="mt-1 text-sm font-semibold leading-6 text-[var(--ink)]">
                                        {plan.assistantReply}
                                    </p>
                                    {plan.pamphletPreviewSummary ? (
                                        <p className="mt-1.5 text-xs text-[var(--mid)]">
                                            <strong>Pamphlet Plan:</strong> {plan.pamphletPreviewSummary}
                                        </p>
                                    ) : null}
                                </div>
                            </div>
                        </div>

                        <div className="dashboard-panel space-y-5 p-4 sm:p-6">
                            {/* Q1: What to create */}
                            <div>
                                <label className="field-label">1. What should ORVA create for you?</label>
                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                                    {[
                                        { id: "both", label: "Both Pamphlet + Reel", sub: "Best for full campaign (4 credits)" },
                                        { id: "pamphlet", label: "Pamphlet / Flyer Only", sub: "HD Poster + IG/WA ready (1 credit)" },
                                        { id: "reel", label: "Explainer Reel Only", sub: "5-scene animated + voice (3 credits)" },
                                    ].map((opt) => (
                                        <button
                                            key={opt.id}
                                            type="button"
                                            onClick={() => setOutputType(opt.id)}
                                            className={`cursor-pointer rounded-2xl border-2 p-3 text-left transition ${
                                                outputType === opt.id
                                                    ? "border-[var(--accent)] bg-[var(--accent-light)]"
                                                    : "border-[var(--border)] bg-[var(--white)] hover:border-blue-300"
                                            }`}
                                        >
                                            <p className="text-xs font-extrabold text-[var(--ink)] sm:text-sm">{opt.label}</p>
                                            <p className="mt-0.5 text-[11px] text-[var(--mid)]">{opt.sub}</p>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Q2: Language & Voiceover */}
                            <div className="grid gap-4 md:grid-cols-2">
                                <div>
                                    <label className="field-label">2. Which language do you prefer?</label>
                                    <div className="grid grid-cols-3 gap-2">
                                        {["Hinglish", "English", "Hindi"].map((lang) => (
                                            <button
                                                key={lang}
                                                type="button"
                                                onClick={() => setLanguage(lang)}
                                                className={`cursor-pointer rounded-xl border-2 py-2.5 text-xs font-extrabold transition ${
                                                    language === lang
                                                        ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                                                        : "border-[var(--border)] bg-[var(--white)] text-[var(--ink)]"
                                                }`}
                                            >
                                                {lang}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div>
                                    <label className="field-label">3. Visual Style / Color Theme</label>
                                    <div className="grid grid-cols-2 gap-1.5">
                                        {Object.values(PROMPT_THEMES).map((th) => (
                                            <button
                                                key={th.id}
                                                type="button"
                                                onClick={() => setThemeId(th.id)}
                                                className={`cursor-pointer rounded-xl border-2 px-2.5 py-2 text-left text-[11px] font-bold transition ${
                                                    themeId === th.id
                                                        ? "border-[var(--accent)] bg-[var(--accent-light)] text-[var(--accent)]"
                                                        : "border-[var(--border)] bg-[var(--white)] text-[var(--ink)]"
                                                }`}
                                            >
                                                {th.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            {/* AI Smart Business-Specific Questions */}
                            {(plan.followUpQuestions || []).map((q, idx) => (
                                <div key={q.id || idx}>
                                    <label className="field-label">{idx + 4}. {q.question}</label>
                                    <div className="flex flex-wrap gap-2">
                                        {(q.options || []).map((opt) => (
                                            <button
                                                key={opt}
                                                type="button"
                                                onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                                                className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                                                    answers[q.id] === opt
                                                        ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                                                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:border-blue-400"
                                                }`}
                                            >
                                                {opt}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            ))}

                            {/* Offer Hook + Brand Footer Info */}
                            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                                <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--accent)]">
                                    Your Creator / Business Branding (Highlighted on Poster &amp; Reel CTA)
                                </p>
                                <p className="mt-0.5 text-[11px] text-[var(--mid)]">
                                    Shown prominently so viewers follow, DM, or contact YOU directly.
                                </p>
                                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                                    <div>
                                        <label className="field-label text-[11px]">Creator Name / Brand Name *</label>
                                        <input
                                            className="form-field py-2 text-xs"
                                            value={brand.shopName}
                                            onChange={(e) => setBrand((p) => ({ ...p, shopName: e.target.value }))}
                                            placeholder="e.g. @rahulcreates / Roshan Libas"
                                        />
                                    </div>
                                    <div>
                                        <label className="field-label text-[11px]">Instagram Handle / WhatsApp / CTA *</label>
                                        <input
                                            className="form-field py-2 text-xs"
                                            value={brand.whatsapp || brand.phone}
                                            onChange={(e) => setBrand((p) => ({ ...p, whatsapp: e.target.value, phone: e.target.value }))}
                                            placeholder="e.g. Follow @rahulcreates OR +91 98765 43210"
                                        />
                                    </div>
                                    <div>
                                        <label className="field-label text-[11px]">Owner / Coach Name (Optional)</label>
                                        <input
                                            className="form-field py-2 text-xs"
                                            value={brand.contactName}
                                            onChange={(e) => setBrand((p) => ({ ...p, contactName: e.target.value }))}
                                            placeholder="e.g. Deeptilata Bhoi · Senior Coach"
                                        />
                                    </div>
                                    <div>
                                        <label className="field-label text-[11px]">Website / Shop Link (Optional)</label>
                                        <input
                                            className="form-field py-2 text-xs"
                                            value={brand.website}
                                            onChange={(e) => setBrand((p) => ({ ...p, website: e.target.value }))}
                                            placeholder="e.g. www.yourbusiness.com"
                                        />
                                    </div>
                                    <div>
                                        <label className="field-label text-[11px]">Offer / Highlight Banner</label>
                                        <input
                                            className="form-field py-2 text-xs"
                                            value={offerText}
                                            onChange={(e) => setOfferText(e.target.value)}
                                            placeholder="e.g. GET RESULTS IN 10 DAYS"
                                        />
                                    </div>
                                    <div>
                                        <label className="field-label text-[11px]">Shop / Clinic Address (Optional)</label>
                                        <input
                                            className="form-field py-2 text-xs"
                                            value={brand.address}
                                            onChange={(e) => setBrand((p) => ({ ...p, address: e.target.value }))}
                                            placeholder="Shop No., Street, Landmark, City"
                                        />
                                    </div>
                                </div>

                                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
                                        <button
                                            type="button"
                                            onClick={() => logoInputRef.current?.click()}
                                            className="btn-secondary btn-sm rounded-full px-3 text-xs"
                                        >
                                            <Upload className="h-3.5 w-3.5" />
                                            {brand.logoDataUrl ? "Change Logo ✓" : "Upload Logo (Optional)"}
                                        </button>
                                    </div>
                                    {outputType !== "pamphlet" ? (
                                        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[var(--ink)]">
                                            <input
                                                type="checkbox"
                                                checked={includeVoiceover}
                                                onChange={(e) => setIncludeVoiceover(e.target.checked)}
                                            />
                                            <Volume2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                                            Include AI Voiceover ({language})
                                        </label>
                                    ) : null}
                                </div>

                                {outputType !== "pamphlet" && includeVoiceover ? (
                                    <div className="mt-3 border-t border-[var(--border)] pt-3">
                                        <label className="field-label text-[11px]">Choose Voiceover Style</label>
                                        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                                            {VOICE_OPTIONS.map((v) => (
                                                <button
                                                    key={v.id}
                                                    type="button"
                                                    onClick={() => setVoice(v.id)}
                                                    className={`cursor-pointer rounded-xl border px-2.5 py-2 text-left transition ${
                                                        voice === v.id
                                                            ? "border-[var(--accent)] bg-[var(--accent)] text-white shadow-sm"
                                                            : "border-[var(--border)] bg-[var(--white)] text-[var(--ink)] hover:border-blue-300"
                                                    }`}
                                                >
                                                    <span className="block text-xs font-extrabold">{v.label}</span>
                                                    <span className={`block text-[10px] ${voice === v.id ? "text-blue-100" : "text-[var(--mid)]"}`}>
                                                        {v.tag}
                                                    </span>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                ) : null}
                            </div>

                            {/* Proposed 5-Scene Reel Preview */}
                            {outputType !== "pamphlet" && Array.isArray(plan.reelScenesOutline) && plan.reelScenesOutline.length ? (
                                <div className="rounded-2xl border border-[var(--border)] bg-[var(--white)] p-3.5">
                                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--muted)]">
                                        Proposed 5-Scene Explainer Reel Storyboard
                                    </p>
                                    <ul className="mt-2 space-y-1 text-xs text-[var(--mid)]">
                                        {plan.reelScenesOutline.map((line, i) => (
                                            <li key={i} className="leading-5">• {line}</li>
                                        ))}
                                    </ul>
                                </div>
                            ) : null}

                            {generating ? (
                                <div className="rounded-2xl border border-blue-200 bg-[var(--accent-light)] p-4">
                                    <div className="flex items-center justify-between text-xs font-extrabold text-[var(--accent)] sm:text-sm">
                                        <span className="flex items-center gap-2">
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                            {genStatus || "Creating your campaign..."}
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

                            {/* Consent Bar */}
                            {!hasEnoughCredits ? (
                                <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
                                    <p className="font-extrabold">
                                        Not enough AI Credits for this selection ({usage?.remainingCredits || 0} left · needs {selectedCreditCost}).
                                    </p>
                                    <p className="mt-1">
                                        {usage?.isTrial
                                            ? "Your 7-day trial includes 4 AI Credits (1 Flyer + 1 Animated Video). Choose Flyer Only (1 credit) if you have 1 credit left, or contact ORVA Admin to upgrade."
                                            : "Contact ORVA Admin on WhatsApp to add a 30-credit top-up pack (₹499)."}
                                    </p>
                                </div>
                            ) : null}

                            <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-4">
                                <button
                                    type="button"
                                    disabled={generating}
                                    onClick={() => setStage(1)}
                                    className="btn-secondary btn-sm w-auto shrink-0 rounded-full px-4 text-xs"
                                >
                                    <ArrowLeft className="h-3.5 w-3.5" />
                                    Edit Idea
                                </button>
                                <button
                                    type="button"
                                    disabled={generating || !hasEnoughCredits}
                                    onClick={handleApproveAndGenerate}
                                    className="btn-liquid min-w-0 flex-1 justify-center px-5 py-3 text-xs disabled:opacity-50 sm:flex-none sm:text-sm"
                                >
                                    {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                                    {generating
                                        ? "Generating..."
                                        : usage?.unlimited
                                            ? "Approve & Generate Now ✨"
                                            : `Approve & Generate (${selectedCreditCost} ${selectedCreditCost === 1 ? "Credit" : "Credits"})`}
                                </button>
                            </div>
                        </div>
                    </section>
                ) : null}

                {/* STAGE 3: Generated Pamphlet + Motion-Graphics Reel + Auto-Save & 1-Tap Publish */}
                {stage === 3 ? (
                    <div className="space-y-5">
                        <div className="grid gap-5 lg:grid-cols-2">
                            {/* PAMPHLET CARD */}
                            {pamphletPreviewUrl ? (
                                <section className="dashboard-panel flex flex-col p-4 sm:p-5">
                                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            <ImageIcon className="h-4 w-4 text-[var(--accent)]" />
                                            <h2 className="text-base font-extrabold text-[var(--ink)]">Branded Pamphlet / Flyer</h2>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => setEditingPamphlet((v) => !v)}
                                                className="btn-secondary btn-sm rounded-full px-3 text-xs"
                                            >
                                                <Pencil className="h-3 w-3" />
                                                {editingPamphlet ? "Done" : "Edit Text"}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={downloadPamphlet}
                                                className="btn-secondary btn-sm rounded-full px-3 text-xs"
                                            >
                                                <Download className="h-3 w-3" />
                                                PNG
                                            </button>
                                        </div>
                                    </div>

                                    {editingPamphlet && pamphletData ? (
                                        <div className="mb-3 grid gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 text-xs">
                                            <input
                                                className="form-field py-1.5 text-xs"
                                                value={pamphletData.topHeadline || ""}
                                                onChange={(e) => setPamphletData((p) => ({ ...p, topHeadline: e.target.value }))}
                                                placeholder="Top Headline"
                                            />
                                            <input
                                                className="form-field py-1.5 text-xs"
                                                value={pamphletData.accentHeadline || ""}
                                                onChange={(e) => setPamphletData((p) => ({ ...p, accentHeadline: e.target.value }))}
                                                placeholder="Accent Headline"
                                            />
                                            <input
                                                className="form-field py-1.5 text-xs"
                                                value={pamphletData.offerBanner || ""}
                                                onChange={(e) => setPamphletData((p) => ({ ...p, offerBanner: e.target.value }))}
                                                placeholder="Offer Ribbon"
                                            />
                                            <div className="grid grid-cols-2 gap-1.5 pt-1">
                                                <input
                                                    className="form-field py-1.5 text-xs"
                                                    value={brand.shopName}
                                                    onChange={(e) => setBrand((p) => ({ ...p, shopName: e.target.value }))}
                                                    placeholder="Business Name"
                                                />
                                                <input
                                                    className="form-field py-1.5 text-xs"
                                                    value={brand.whatsapp || brand.phone}
                                                    onChange={(e) => setBrand((p) => ({ ...p, whatsapp: e.target.value, phone: e.target.value }))}
                                                    placeholder="WhatsApp / Phone"
                                                />
                                                <input
                                                    className="form-field py-1.5 text-xs"
                                                    value={brand.website}
                                                    onChange={(e) => setBrand((p) => ({ ...p, website: e.target.value }))}
                                                    placeholder="Website (Optional)"
                                                />
                                                <input
                                                    className="form-field py-1.5 text-xs"
                                                    value={brand.address}
                                                    onChange={(e) => setBrand((p) => ({ ...p, address: e.target.value }))}
                                                    placeholder="Address (Optional)"
                                                />
                                            </div>
                                            <div className="flex flex-wrap gap-1.5 pt-1">
                                                {Object.values(PROMPT_THEMES).map((th) => (
                                                    <button
                                                        key={th.id}
                                                        type="button"
                                                        onClick={() => setThemeId(th.id)}
                                                        className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                                                            themeId === th.id ? "bg-[var(--accent)] text-white" : "bg-white text-slate-700"
                                                        }`}
                                                    >
                                                        {th.label}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    ) : null}

                                    <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-slate-100 shadow-sm">
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img src={pamphletPreviewUrl} alt="Generated AI Pamphlet" className="w-full object-contain" />
                                    </div>

                                    <div className="mt-4 space-y-2">
                                        <div className="grid grid-cols-2 gap-2">
                                            <button
                                                type="button"
                                                onClick={downloadPamphlet}
                                                className="btn-secondary justify-center py-2.5 text-xs font-extrabold"
                                            >
                                                <Download className="h-4 w-4" />
                                                Save to Device
                                            </button>
                                            <button
                                                type="button"
                                                disabled={savingProduct}
                                                onClick={handleSavePamphletToProducts}
                                                className="btn-primary justify-center py-2.5 text-xs font-extrabold"
                                            >
                                                {savingProduct ? (
                                                    <Loader2 className="h-4 w-4 animate-spin" />
                                                ) : savedProduct ? (
                                                    <CheckCircle2 className="h-4 w-4" />
                                                ) : (
                                                    <Check className="h-4 w-4" />
                                                )}
                                                {savingProduct
                                                    ? "Saving..."
                                                    : savedProduct
                                                        ? "In Products ✓"
                                                        : "Save to Products"}
                                            </button>
                                        </div>

                                        <div className="grid grid-cols-2 gap-2">
                                            <button
                                                type="button"
                                                disabled={Boolean(publishingChannel)}
                                                onClick={() => handlePublishPamphlet("instagram")}
                                                className="btn-secondary justify-center py-2 text-xs font-bold"
                                            >
                                                {publishingChannel === "pamphlet-instagram" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                                                Post Instagram
                                            </button>
                                            <button
                                                type="button"
                                                disabled={Boolean(publishingChannel)}
                                                onClick={() => handlePublishPamphlet("facebook")}
                                                className="btn-secondary justify-center py-2 text-xs font-bold"
                                            >
                                                {publishingChannel === "pamphlet-facebook" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                                                Post Facebook
                                            </button>
                                        </div>
                                    </div>
                                </section>
                            ) : null}

                            {/* REEL CARD */}
                            {reelVideoUrl ? (
                                <section className="dashboard-panel flex flex-col p-4 sm:p-5">
                                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            <Film className="h-4 w-4 text-[var(--accent)]" />
                                            <h2 className="text-base font-extrabold text-[var(--ink)]">Animated Explainer Reel</h2>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={downloadReel}
                                            className="btn-secondary btn-sm rounded-full px-3 text-xs"
                                        >
                                            <Download className="h-3 w-3" />
                                            Download Video
                                        </button>
                                    </div>

                                    <div className="mx-auto aspect-[9/16] w-full max-w-[300px] overflow-hidden rounded-3xl border border-[var(--border)] bg-slate-950 shadow-xl">
                                        <video src={reelVideoUrl} controls playsInline className="h-full w-full object-cover" />
                                    </div>

                                    <div className="mt-4 space-y-2">
                                        <div className="grid grid-cols-2 gap-2">
                                            <button
                                                type="button"
                                                disabled={downloadingReel}
                                                onClick={downloadReel}
                                                className="btn-secondary justify-center py-2.5 text-xs font-extrabold"
                                            >
                                                {downloadingReel ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                                                {downloadingReel ? "Saving..." : "Save to Device"}
                                            </button>
                                            <button
                                                type="button"
                                                disabled={savingReel}
                                                onClick={handleSaveReelToLibrary}
                                                className="btn-primary justify-center py-2.5 text-xs font-extrabold"
                                            >
                                                {savingReel ? (
                                                    <Loader2 className="h-4 w-4 animate-spin" />
                                                ) : savedReel ? (
                                                    <CheckCircle2 className="h-4 w-4" />
                                                ) : (
                                                    <Check className="h-4 w-4" />
                                                )}
                                                {savingReel
                                                    ? "Saving..."
                                                    : savedReel
                                                        ? "In Reels ✓"
                                                        : "Save to Reels"}
                                            </button>
                                        </div>

                                        <div className="grid grid-cols-2 gap-2">
                                            <button
                                                type="button"
                                                disabled={Boolean(publishingChannel)}
                                                onClick={() => handlePublishReel("instagram")}
                                                className="btn-secondary justify-center py-2 text-xs font-bold"
                                            >
                                                {publishingChannel === "reel-instagram" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                                                Publish IG Reel
                                            </button>
                                            <button
                                                type="button"
                                                disabled={Boolean(publishingChannel)}
                                                onClick={() => handlePublishReel("facebook")}
                                                className="btn-secondary justify-center py-2 text-xs font-bold"
                                            >
                                                {publishingChannel === "reel-facebook" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                                                Publish FB Reel
                                            </button>
                                        </div>
                                    </div>
                                </section>
                            ) : null}
                        </div>

                        {/* SEO Caption + Direct WhatsApp/Telegram Share */}
                        <section className="dashboard-panel p-4 sm:p-5">
                            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                <h3 className="text-sm font-extrabold text-[var(--ink)]">SEO Caption &amp; Hashtags</h3>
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
                                    <button
                                        type="button"
                                        onClick={shareToWhatsApp}
                                        className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                                    >
                                        <MessageCircle className="h-3.5 w-3.5" />
                                        WhatsApp
                                    </button>
                                    <button
                                        type="button"
                                        onClick={shareToTelegram}
                                        className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-3 text-xs font-bold text-sky-800 hover:bg-sky-100"
                                    >
                                        <Send className="h-3.5 w-3.5" />
                                        Telegram
                                    </button>
                                </div>
                            </div>
                            <textarea
                                rows={4}
                                value={socialCaption}
                                onChange={(e) => setSocialCaption(e.target.value)}
                                className="form-field bg-[var(--white)] text-xs leading-6 text-[var(--ink)] sm:text-sm"
                            />
                            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                                <button
                                    type="button"
                                    onClick={() => setStage(2)}
                                    className="btn-secondary btn-sm rounded-full px-4 text-xs"
                                >
                                    <RefreshCw className="h-3.5 w-3.5" />
                                    Tweak Choices &amp; Regenerate
                                </button>
                                <div className="flex gap-2">
                                    <Link href="/dashboard/products" className="btn-ghost btn-sm rounded-full text-xs">
                                        View Products →
                                    </Link>
                                    <Link href="/dashboard/reel-studio" className="btn-ghost btn-sm rounded-full text-xs">
                                        Open Reel Studio →
                                    </Link>
                                </div>
                            </div>
                        </section>
                    </div>
                ) : null}
            </DashboardShell>
        </AuthGate>
    );
}
