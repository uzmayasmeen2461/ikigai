"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
    ArrowLeft,
    ArrowRight,
    Check,
    CheckCircle2,
    Copy,
    Download,
    Film,
    ImagePlus,
    Loader2,
    Send,
    Sparkles,
    Upload,
    Volume2,
} from "lucide-react";
import { productName } from "../../../app/lib/inventory";
import { formatINR } from "../../../app/lib/pricing";
import { reelMusicLibrary, reelTemplates } from "../../../app/lib/reels";
import { getAuthToken } from "../../../app/lib/supabase";
import { AuthGate } from "../../AuthGate";
import { DashboardShell } from "../../DashboardShell";
import { EmptyState, FeedbackMessage } from "../../DashboardUI";
import { MusicPicker } from "../MusicPicker";
import { ScheduleOnCalendarBox } from "../ScheduleOnCalendarBox";

function mediaRecorderOptions() {
    if (typeof window === "undefined" || typeof window.MediaRecorder === "undefined") return undefined;
    const mimeType = window.MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
        ? "video/webm;codecs=vp9"
        : window.MediaRecorder.isTypeSupported("video/webm")
            ? "video/webm"
            : "";
    return mimeType ? { mimeType } : undefined;
}

function loadAudioElement(url) {
    return new Promise((resolve, reject) => {
        const audio = document.createElement("audio");
        audio.crossOrigin = "anonymous";
        audio.preload = "auto";
        audio.loop = true;
        audio.oncanplaythrough = () => resolve(audio);
        audio.onloadedmetadata = () => resolve(audio);
        audio.onerror = () => reject(new Error("Could not load selected music track."));
        audio.src = url;
    });
}

async function prepareCanvasRecording(canvas, audioUrl = "") {
    const canvasStream = canvas.captureStream(30);
    if (!audioUrl) {
        return {
            stream: canvasStream,
            start: async () => {},
            stop: () => canvasStream.getTracks().forEach((track) => track.stop()),
        };
    }

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
        return {
            stream: canvasStream,
            start: async () => {},
            stop: () => canvasStream.getTracks().forEach((track) => track.stop()),
        };
    }

    const audio = await loadAudioElement(audioUrl);
    const audioContext = new AudioContextClass();
    const source = audioContext.createMediaElementSource(audio);
    const gain = audioContext.createGain();
    const destination = audioContext.createMediaStreamDestination();
    gain.gain.value = 0.72;
    source.connect(gain);
    gain.connect(destination);
    const stream = new MediaStream([
        ...canvasStream.getVideoTracks(),
        ...destination.stream.getAudioTracks(),
    ]);

    return {
        stream,
        start: async () => {
            audio.currentTime = 0;
            await audioContext.resume();
            await audio.play();
        },
        stop: () => {
            audio.pause();
            canvasStream.getTracks().forEach((track) => track.stop());
            stream.getTracks().forEach((track) => track.stop());
            audioContext.close().catch(() => {});
        },
    };
}

function loadImageElement(url) {
    return new Promise((resolve, reject) => {
        const img = new window.Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("Could not load product photo for reel rendering."));
        img.src = url;
    });
}

function paletteForTemplate(templateId) {
    if (templateId === "luxury-showcase") return { bg: "#050B17", accent: "#E5C17B", badgeBg: "#E5C17B", badgeText: "#050B17" };
    if (templateId === "festival-offer") return { bg: "#260E1A", accent: "#FBBF24", badgeBg: "#FBBF24", badgeText: "#260E1A" };
    if (templateId === "best-sellers") return { bg: "#0A1328", accent: "#93C5FD", badgeBg: "#3B82F6", badgeText: "#FFFFFF" };
    if (templateId === "new-arrival") return { bg: "#071827", accent: "#5EEAD4", badgeBg: "#FFFFFF", badgeText: "#0F1923" };
    return { bg: "#081A36", accent: "#7DD3FC", badgeBg: "#1B4FD8", badgeText: "#FFFFFF" };
}

async function renderTemplateReelVideo({ products, templateId, hookText, ctaText, offerBadge, audioUrl, onProgress }) {
    if (typeof window === "undefined" || typeof window.MediaRecorder === "undefined") {
        throw new Error("Your browser does not support in-browser reel rendering. Please upload a video in Step 1 instead.");
    }

    const selected = products.filter((p) => p.cleaned_image_url || p.image_url).slice(0, 8);
    if (!selected.length) throw new Error("Choose at least 1 product photo first.");

    const canvas = document.createElement("canvas");
    canvas.width = 720;
    canvas.height = 1280;
    const ctx = canvas.getContext("2d");
    if (!ctx || typeof canvas.captureStream !== "function") {
        throw new Error("Your browser does not support canvas video recording.");
    }

    const palette = paletteForTemplate(templateId);
    const loadedImages = [];
    for (const item of selected) {
        const img = await loadImageElement(item.cleaned_image_url || item.image_url);
        loadedImages.push({ product: item, img });
    }

    const recording = await prepareCanvasRecording(canvas, audioUrl);
    const recorder = new window.MediaRecorder(recording.stream, mediaRecorderOptions());
    const chunks = [];
    recorder.ondataavailable = (event) => {
        if (event.data?.size) chunks.push(event.data);
    };
    const done = new Promise((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: "video/webm" }));
    });

    recorder.start();
    await recording.start();

    const framesPerSlide = 36;
    const totalFrames = loadedImages.length * framesPerSlide + 24;
    let renderedFrames = 0;

    for (let slideIdx = 0; slideIdx < loadedImages.length; slideIdx += 1) {
        const { product, img } = loadedImages[slideIdx];
        const title = productName(product);
        const priceLabel = Number(product.price || 0) > 0 ? formatINR(product.price) : "";

        for (let frame = 0; frame < framesPerSlide; frame += 1) {
            const progress = frame / framesPerSlide;
            const zoom = 1 + progress * 0.08;

            ctx.fillStyle = palette.bg;
            ctx.fillRect(0, 0, 720, 1280);

            const baseScale = Math.max(720 / img.width, 1280 / img.height) * zoom;
            const drawW = img.width * baseScale;
            const drawH = img.height * baseScale;
            ctx.drawImage(img, (720 - drawW) / 2, (1280 - drawH) / 2, drawW, drawH);

            const grad = ctx.createLinearGradient(0, 560, 0, 1280);
            grad.addColorStop(0, "rgba(0,0,0,0.05)");
            grad.addColorStop(1, "rgba(5,10,20,0.9)");
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, 720, 1280);

            // Top offer badge
            if (offerBadge) {
                ctx.fillStyle = palette.badgeBg;
                const badgeW = Math.min(460, offerBadge.length * 16 + 64);
                ctx.beginPath();
                ctx.roundRect(42, 74, badgeW, 56, 28);
                ctx.fill();
                ctx.fillStyle = palette.badgeText;
                ctx.font = "800 24px Inter, system-ui, sans-serif";
                ctx.fillText(offerBadge.slice(0, 24), 72, 110);
            }

            // Hook pill on slide 1
            if (slideIdx === 0 && hookText) {
                ctx.fillStyle = "rgba(15, 25, 35, 0.72)";
                ctx.beginPath();
                ctx.roundRect(42, 150, 636, 70, 20);
                ctx.fill();
                ctx.fillStyle = "#ffffff";
                ctx.font = "800 30px Inter, system-ui, sans-serif";
                ctx.fillText(hookText.slice(0, 32), 66, 195);
            }

            // Product info at bottom
            ctx.fillStyle = "#ffffff";
            ctx.font = "800 46px Inter, system-ui, sans-serif";
            ctx.fillText(title.slice(0, 24), 44, 1060);

            if (priceLabel) {
                ctx.fillStyle = palette.accent;
                ctx.font = "900 42px Inter, system-ui, sans-serif";
                ctx.fillText(priceLabel, 44, 1122);
            }

            ctx.fillStyle = "rgba(255,255,255,0.92)";
            ctx.font = "700 26px Inter, system-ui, sans-serif";
            ctx.fillText((ctaText || "DM to order").slice(0, 34), 44, 1185);

            renderedFrames += 1;
            onProgress(Math.min(92, Math.round((renderedFrames / totalFrames) * 92)));
            await new Promise((resolve) => setTimeout(resolve, 42));
        }
    }

    // End CTA card
    for (let frame = 0; frame < 24; frame += 1) {
        ctx.fillStyle = palette.bg;
        ctx.fillRect(0, 0, 720, 1280);
        ctx.textAlign = "center";
        ctx.fillStyle = palette.accent;
        ctx.font = "800 30px Inter, system-ui, sans-serif";
        ctx.fillText((offerBadge || "SHOP NOW").toUpperCase().slice(0, 26), 360, 520);
        ctx.fillStyle = "#ffffff";
        ctx.font = "900 54px Inter, system-ui, sans-serif";
        ctx.fillText((ctaText || "DM to order today").slice(0, 22), 360, 620);
        ctx.font = "600 26px Inter, system-ui, sans-serif";
        ctx.fillStyle = "rgba(255,255,255,0.75)";
        ctx.fillText("Created with ORVA", 360, 700);
        ctx.textAlign = "left";
        renderedFrames += 1;
        onProgress(Math.min(96, Math.round((renderedFrames / totalFrames) * 96)));
        await new Promise((resolve) => setTimeout(resolve, 42));
    }

    recorder.stop();
    const blob = await done;
    recording.stop();
    return blob;
}

function defaultCaption(products = [], hook = "", cta = "") {
    const names = products.slice(0, 3).map((p) => `${productName(p)}${Number(p.price || 0) > 0 ? ` (${formatINR(p.price)})` : ""}`);
    return [
        hook || "New arrival for you ✨",
        names.length ? `Featured in this reel: ${names.join(", ")}.` : "Fresh picks ready for orders today.",
        cta || "DM to order",
        "#ShopLocal #SmallBusiness #NewArrival #Reels #ORVA",
    ].filter(Boolean).join("\n\n");
}

export function ReelStudioPage() {
    const [step, setStep] = useState(1);
    const [sourceMode, setSourceMode] = useState("products"); // "products" | "video"
    const [products, setProducts] = useState([]);
    const [connections, setConnections] = useState([]);
    const [loading, setLoading] = useState(true);

    // Step 1 selections
    const [selectedProductIds, setSelectedProductIds] = useState([]);
    const [uploadedVideoUrl, setUploadedVideoUrl] = useState("");
    const [uploadingVideo, setUploadingVideo] = useState(false);

    // Step 2 style & music
    const [templateId, setTemplateId] = useState(reelTemplates[0].id);
    const [musicUrl, setMusicUrl] = useState(reelMusicLibrary[0].url);
    const [musicName, setMusicName] = useState(reelMusicLibrary[0].name);
    const [hookText, setHookText] = useState(reelTemplates[0].hookText);
    const [offerBadge, setOfferBadge] = useState("New Arrival");
    const [ctaText, setCtaText] = useState(reelTemplates[0].ctaText);
    const [caption, setCaption] = useState("");
    const [writingAi, setWritingAi] = useState(false);

    // Generation & Step 3 publish
    const [generating, setGenerating] = useState(false);
    const [renderProgress, setRenderProgress] = useState(0);
    const [finalVideoUrl, setFinalVideoUrl] = useState("");
    const [publishing, setPublishing] = useState("");
    const [publishResults, setPublishResults] = useState({});
    const [message, setMessage] = useState({ type: "", text: "" });

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const token = await getAuthToken();
            const [invRes, connRes] = await Promise.all([
                fetch("/api/inventory", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }),
                fetch("/api/connections", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }),
            ]);
            const invData = await invRes.json().catch(() => ({}));
            const connData = await connRes.json().catch(() => ({}));
            setProducts((invData.products || []).filter((p) => p.cleaned_image_url || p.image_url));
            setConnections(connData.connections || []);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        queueMicrotask(loadData);
    }, [loadData]);

    const selectedProducts = useMemo(
        () => selectedProductIds.map((id) => products.find((p) => p.id === id)).filter(Boolean),
        [products, selectedProductIds]
    );

    const activeTemplate = useMemo(
        () => reelTemplates.find((t) => t.id === templateId) || reelTemplates[0],
        [templateId]
    );
    const activePalette = useMemo(() => paletteForTemplate(templateId), [templateId]);

    const igConnected = connections.some((c) => c.channel === "instagram" && c.status === "connected");
    const fbConnected = connections.some((c) => c.channel === "facebook" && c.status === "connected");

    const toggleProduct = (productId) => {
        setMessage({ type: "", text: "" });
        setSelectedProductIds((current) => {
            if (current.includes(productId)) return current.filter((id) => id !== productId);
            if (current.length >= 8) {
                setMessage({ type: "warning", text: "You can select up to 8 product photos per reel." });
                return current;
            }
            return [...current, productId];
        });
    };

    const handleUploadVideo = async (event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        setUploadingVideo(true);
        setMessage({ type: "", text: "" });
        try {
            const token = await getAuthToken();
            const formData = new FormData();
            formData.append("file", file);
            formData.append("label", file.name);
            const response = await fetch("/api/reels/upload-video", {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` },
                body: formData,
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok || !result.url) {
                setMessage({ type: "error", text: result.error || "Could not upload video." });
                return;
            }
            setUploadedVideoUrl(result.url);
            setFinalVideoUrl(result.url);
            setSourceMode("video");
            setMessage({ type: "success", text: "Video uploaded! Ready for Step 2." });
        } finally {
            setUploadingVideo(false);
        }
    };

    const goToStep2 = () => {
        if (sourceMode === "products" && selectedProducts.length === 0) {
            setMessage({ type: "error", text: "Select at least 1 product photo, or upload a video." });
            return;
        }
        if (sourceMode === "video" && !uploadedVideoUrl) {
            setMessage({ type: "error", text: "Upload a video file first, or switch to My Products." });
            return;
        }
        if (!caption.trim()) {
            setCaption(defaultCaption(selectedProducts, hookText, ctaText));
        }
        setMessage({ type: "", text: "" });
        setStep(2);
    };

    const writeCaptionWithAi = async () => {
        setWritingAi(true);
        setMessage({ type: "", text: "" });
        try {
            const token = await getAuthToken();
            const primaryProduct = selectedProducts[0];
            const response = await fetch("/api/reels/write-ai", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    productName: primaryProduct ? productName(primaryProduct) : "Featured Product",
                    price: primaryProduct?.price || "",
                    templateName: activeTemplate.name,
                    hook: hookText,
                    cta: ctaText,
                }),
            });
            const result = await response.json().catch(() => ({}));
            if (response.ok && (result.caption || result.reel_caption)) {
                if (result.hook || result.reel_hook) setHookText(result.hook || result.reel_hook);
                if (result.cta || result.reel_cta) setCtaText(result.cta || result.reel_cta);
                setCaption([
                    result.hook || result.reel_hook || hookText,
                    result.caption || result.reel_caption,
                    result.cta || result.reel_cta || ctaText,
                    result.hashtags || result.reel_hashtags,
                ].filter(Boolean).join("\n\n"));
                setMessage({ type: "success", text: "AI reel caption generated!" });
            } else {
                setCaption(defaultCaption(selectedProducts, hookText, ctaText));
            }
        } catch {
            setCaption(defaultCaption(selectedProducts, hookText, ctaText));
        } finally {
            setWritingAi(false);
        }
    };

    const handleGenerateAndContinue = async () => {
        setMessage({ type: "", text: "" });

        if (sourceMode === "video" && uploadedVideoUrl) {
            setFinalVideoUrl(uploadedVideoUrl);
            setPublishResults({});
            setStep(3);
            return;
        }

        if (!selectedProducts.length) {
            setMessage({ type: "error", text: "Select at least 1 product photo in Step 1." });
            return;
        }

        setGenerating(true);
        setRenderProgress(5);
        try {
            const blob = await renderTemplateReelVideo({
                products: selectedProducts,
                templateId,
                hookText: hookText.trim(),
                ctaText: ctaText.trim(),
                offerBadge: offerBadge.trim(),
                audioUrl: musicUrl,
                onProgress: setRenderProgress,
            });

            setRenderProgress(97);
            const token = await getAuthToken();
            const formData = new FormData();
            formData.append("file", new File([blob], `orva-reel-${Date.now()}.webm`, { type: "video/webm" }));
            formData.append("label", activeTemplate.id);

            const uploadRes = await fetch("/api/reels/upload-video", {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` },
                body: formData,
            });
            const uploadData = await uploadRes.json().catch(() => ({}));

            if (!uploadRes.ok || !uploadData.url) {
                // Still allow local preview & download if upload fails
                const localUrl = URL.createObjectURL(blob);
                setFinalVideoUrl(localUrl);
                setMessage({ type: "warning", text: uploadData.error || "Reel generated locally for download. Upload failed for direct publishing." });
            } else {
                setFinalVideoUrl(uploadData.url);
                setMessage({ type: "success", text: "Your Reel is generated and ready to publish!" });
            }

            setRenderProgress(100);
            setPublishResults({});
            setStep(3);
        } catch (err) {
            setMessage({ type: "error", text: err?.message || "Could not generate reel." });
        } finally {
            setGenerating(false);
        }
    };

    const publishReel = async (channels) => {
        if (!finalVideoUrl) {
            setMessage({ type: "error", text: "Generate or upload a reel video first." });
            return;
        }
        setPublishing(channels.join(","));
        setMessage({ type: "", text: "" });
        const token = await getAuthToken();
        const nextResults = { ...publishResults };

        for (const channel of channels) {
            const endpoint = channel === "instagram"
                ? "/api/instagram/reels/test-publish"
                : "/api/facebook/reels/test-publish";
            try {
                const response = await fetch(endpoint, {
                    method: "POST",
                    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                    body: JSON.stringify({
                        productId: selectedProducts[0]?.id || undefined,
                        caption: caption.trim(),
                        reel: {
                            name: selectedProducts[0] ? productName(selectedProducts[0]) : "ORVA Reel",
                            price: selectedProducts[0]?.price || 0,
                            reel_video_url: finalVideoUrl,
                            reel_hook: hookText,
                            reel_caption: caption,
                            reel_cta: ctaText,
                        },
                    }),
                });
                const data = await response.json().catch(() => ({}));
                nextResults[channel] = {
                    ok: response.ok,
                    message: response.ok
                        ? (data.message || `${channel === "instagram" ? "Instagram" : "Facebook"} Reel published!`)
                        : (data.error || `Could not publish to ${channel}.`),
                };
            } catch {
                nextResults[channel] = { ok: false, message: `Network error publishing to ${channel}.` };
            }
        }

        setPublishResults(nextResults);
        setPublishing("");
        const allOk = channels.every((ch) => nextResults[ch]?.ok);
        setMessage({
            type: allOk ? "success" : "warning",
            text: allOk ? "Reel published successfully!" : "Check channel status details below.",
        });
    };

    const copyCaption = async () => {
        await navigator.clipboard?.writeText(caption).catch(() => null);
        setMessage({ type: "success", text: "Reel caption copied." });
    };

    const previewProduct = selectedProducts[0] || products[0];

    return (
        <AuthGate allowedRoles="client">
            <DashboardShell
                role="client"
                eyebrow="Reel Studio"
                title="Create & Publish Reels in 3 Steps"
                description="Pick your product photos or upload a video, add a template & music, generate your reel, and publish to Instagram & Facebook."
            >
                <FeedbackMessage type={message.type} className="mb-5">{message.text}</FeedbackMessage>

                {/* 3-Step Visual Stepper */}
                <div className="mb-6 grid grid-cols-3 gap-2 rounded-2xl border border-[var(--border)] bg-[color:var(--liquid-glass)] p-2 shadow-sm backdrop-blur-xl sm:gap-3">
                    {[
                        { num: 1, label: "1. Choose Media" },
                        { num: 2, label: "2. Style & Generate" },
                        { num: 3, label: "3. Publish IG & FB" },
                    ].map((item) => {
                        const active = step === item.num;
                        const completed = step > item.num;
                        return (
                            <button
                                key={item.num}
                                type="button"
                                onClick={() => {
                                    if (item.num === 1) setStep(1);
                                    if (item.num === 2 && (selectedProducts.length > 0 || uploadedVideoUrl)) goToStep2();
                                    if (item.num === 3 && finalVideoUrl) setStep(3);
                                }}
                                className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl px-2 py-3 text-xs font-bold transition sm:text-sm ${
                                    active
                                        ? "bg-[linear-gradient(135deg,#1b4fd8,#3b72f6)] text-white shadow-md shadow-blue-600/25"
                                        : completed
                                            ? "bg-[var(--success-bg)] text-[var(--success)]"
                                            : "text-[var(--mid)] hover:bg-[var(--surface)]"
                                }`}
                            >
                                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-black ${active ? "bg-white/20 text-white" : completed ? "bg-[var(--success)] text-white" : "bg-[var(--surface)] text-[var(--ink)]"}`}>
                                    {completed ? <Check className="h-3.5 w-3.5" /> : item.num}
                                </span>
                                <span className="truncate">{item.label.replace(/^\d+\.\s*/, "")}</span>
                            </button>
                        );
                    })}
                </div>

                {/* STEP 1: Choose Video OR Product Photos */}
                {step === 1 ? (
                    <section className="dashboard-panel p-5 sm:p-6">
                        <h2 className="text-xl font-bold text-[var(--ink)]">Step 1: Choose Product Photos or Upload a Video</h2>
                        <p className="mt-1 text-sm text-[var(--mid)]">Pick what you already have — ORVA handles the rest automatically.</p>

                        <div className="mt-5 grid gap-3 sm:grid-cols-2">
                            <button
                                type="button"
                                onClick={() => setSourceMode("products")}
                                className={`flex cursor-pointer items-center gap-4 rounded-2xl border-2 p-4 text-left transition ${
                                    sourceMode === "products"
                                        ? "border-[var(--accent)] bg-[var(--accent-light)] shadow-md"
                                        : "border-[var(--border)] bg-[var(--white)] hover:border-blue-300"
                                }`}
                            >
                                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent)] text-white">
                                    <ImagePlus className="h-6 w-6" />
                                </span>
                                <div>
                                    <p className="font-bold text-[var(--ink)]">Choose from My Products</p>
                                    <p className="text-xs text-[var(--mid)]">Tap 1 to 8 uploaded product photos to build a reel</p>
                                </div>
                            </button>

                            <button
                                type="button"
                                onClick={() => setSourceMode("video")}
                                className={`flex cursor-pointer items-center gap-4 rounded-2xl border-2 p-4 text-left transition ${
                                    sourceMode === "video"
                                        ? "border-[var(--accent)] bg-[var(--accent-light)] shadow-md"
                                        : "border-[var(--border)] bg-[var(--white)] hover:border-blue-300"
                                }`}
                            >
                                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-600 text-white">
                                    <Film className="h-6 w-6" />
                                </span>
                                <div>
                                    <p className="font-bold text-[var(--ink)]">Upload My Own Video</p>
                                    <p className="text-xs text-[var(--mid)]">Pick an MP4 or MOV video from your phone or laptop</p>
                                </div>
                            </button>
                        </div>

                        {sourceMode === "products" ? (
                            <div className="mt-6">
                                {loading ? (
                                    <div className="flex items-center gap-2 py-10 text-sm text-[var(--mid)]">
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                        Loading your uploaded products...
                                    </div>
                                ) : !products.length ? (
                                    <EmptyState
                                        icon={ImagePlus}
                                        title="No product photos uploaded yet"
                                        description="Upload product photos first so ORVA can turn them into reels in one tap."
                                        action={
                                            <div className="mt-5 flex justify-center">
                                                <Link href="/dashboard/upload-inventory/photos" className="btn-liquid">
                                                    Upload Product Photos
                                                </Link>
                                            </div>
                                        }
                                    />
                                ) : (
                                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                                        {products.map((product) => {
                                            const idx = selectedProductIds.indexOf(product.id);
                                            const selected = idx >= 0;
                                            const img = product.cleaned_image_url || product.image_url;
                                            return (
                                                <button
                                                    key={product.id}
                                                    type="button"
                                                    onClick={() => toggleProduct(product.id)}
                                                    className={`group relative cursor-pointer overflow-hidden rounded-2xl border-2 p-2 text-left transition ${
                                                        selected
                                                            ? "border-[var(--accent)] bg-[var(--accent-light)] shadow-md"
                                                            : "border-[var(--border)] bg-[var(--white)] hover:border-blue-300"
                                                    }`}
                                                >
                                                    <div className="relative aspect-square overflow-hidden rounded-xl bg-[var(--surface)]">
                                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                                        <img src={img} alt={productName(product)} className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
                                                        <span className={`absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full text-xs font-black shadow ${selected ? "bg-[var(--accent)] text-white" : "bg-white/90 text-slate-700"}`}>
                                                            {selected ? idx + 1 : "+"}
                                                        </span>
                                                    </div>
                                                    <p className="mt-2 truncate text-xs font-bold text-[var(--ink)]">{productName(product)}</p>
                                                    <p className="text-xs font-semibold text-[var(--accent)]">{formatINR(product.price || 0)}</p>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="mt-6">
                                <label className="flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed border-[var(--border)] bg-[var(--surface)] px-6 py-10 text-center transition hover:border-[var(--accent)] hover:bg-[var(--accent-light)]">
                                    {uploadingVideo ? (
                                        <Loader2 className="h-10 w-10 animate-spin text-[var(--accent)]" />
                                    ) : (
                                        <Upload className="h-10 w-10 text-[var(--accent)]" />
                                    )}
                                    <span className="mt-3 text-base font-bold text-[var(--ink)]">
                                        {uploadingVideo ? "Uploading your video..." : uploadedVideoUrl ? "Video uploaded — tap to replace" : "Tap to choose video from phone or device"}
                                    </span>
                                    <span className="mt-1 text-xs text-[var(--mid)]">MP4, MOV, or WebM up to 200 MB</span>
                                    <input type="file" accept="video/mp4,video/quicktime,video/webm,video/*" className="sr-only" disabled={uploadingVideo} onChange={handleUploadVideo} />
                                </label>
                                {uploadedVideoUrl ? (
                                    <div className="mx-auto mt-5 max-w-[260px] overflow-hidden rounded-3xl border border-[var(--border)] bg-slate-950 shadow-xl">
                                        <video src={uploadedVideoUrl} controls playsInline className="aspect-[9/16] w-full object-cover" />
                                    </div>
                                ) : null}
                            </div>
                        )}

                        <div className="mt-6 flex flex-col items-center justify-between gap-3 border-t border-[var(--border)] pt-5 sm:flex-row">
                            <p className="text-sm font-semibold text-[var(--mid)]">
                                {sourceMode === "products"
                                    ? `${selectedProducts.length} product photo${selectedProducts.length === 1 ? "" : "s"} selected`
                                    : uploadedVideoUrl
                                        ? "Video ready for Step 2"
                                        : "Upload a video to continue"}
                            </p>
                            <button
                                type="button"
                                disabled={sourceMode === "products" ? selectedProducts.length === 0 : !uploadedVideoUrl || uploadingVideo}
                                onClick={goToStep2}
                                className="btn-liquid w-full sm:w-auto"
                            >
                                Next: Add Template &amp; Music
                                <ArrowRight className="h-4 w-4" />
                            </button>
                        </div>
                    </section>
                ) : null}

                {/* STEP 2: Add Template, Music & Generate Reel */}
                {step === 2 ? (
                    <div className="grid gap-6 lg:grid-cols-[1fr_330px]">
                        <section className="dashboard-panel p-5 sm:p-6">
                            <h2 className="text-xl font-bold text-[var(--ink)]">Step 2: Pick Template, Music &amp; Generate Reel</h2>
                            <p className="mt-1 text-sm text-[var(--mid)]">Choose a style and soundtrack, then tap Generate Reel.</p>

                            {sourceMode === "products" ? (
                                <>
                                    <div className="mt-5">
                                        <label className="field-label">1. Choose Reel Template</label>
                                        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                                            {reelTemplates.map((tpl) => {
                                                const active = tpl.id === templateId;
                                                return (
                                                    <button
                                                        key={tpl.id}
                                                        type="button"
                                                        onClick={() => {
                                                            setTemplateId(tpl.id);
                                                            setHookText(tpl.hookText);
                                                            setCtaText(tpl.ctaText);
                                                        }}
                                                        className={`cursor-pointer rounded-2xl border-2 p-3.5 text-left transition ${
                                                            active
                                                                ? "border-[var(--accent)] bg-[var(--accent-light)] shadow-sm"
                                                                : "border-[var(--border)] bg-[var(--white)] hover:border-blue-300"
                                                        }`}
                                                    >
                                                        <span className="dashboard-badge badge-blue">{tpl.styleLabel}</span>
                                                        <p className="mt-2 text-sm font-bold text-[var(--ink)]">{tpl.name}</p>
                                                        <p className="mt-0.5 text-xs text-[var(--mid)]">{tpl.description}</p>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    <div className="mt-6">
                                        <MusicPicker
                                            selectedUrl={musicUrl}
                                            selectedName={musicName}
                                            onChange={({ url, name }) => {
                                                setMusicUrl(url);
                                                setMusicName(name);
                                            }}
                                            onFeedback={setMessage}
                                            label="2. Add Background Music (12 Curated Tracks + Custom Upload)"
                                            helper="Filter by vibe, tap ▶ to listen, or upload your own MP3 / M4A / WAV track."
                                        />
                                    </div>

                                    <div className="mt-5 grid gap-3 sm:grid-cols-3">
                                        <div>
                                            <label className="field-label">Hook Headline</label>
                                            <input className="form-field" value={hookText} onChange={(e) => setHookText(e.target.value)} />
                                        </div>
                                        <div>
                                            <label className="field-label">Top Offer Badge</label>
                                            <input className="form-field" value={offerBadge} onChange={(e) => setOfferBadge(e.target.value)} />
                                        </div>
                                        <div>
                                            <label className="field-label">End CTA</label>
                                            <input className="form-field" value={ctaText} onChange={(e) => setCtaText(e.target.value)} />
                                        </div>
                                    </div>
                                </>
                            ) : (
                                <p className="mt-4 rounded-2xl bg-[var(--accent-light)] p-4 text-sm text-[var(--accent)]">
                                    Your uploaded video is ready! Review or generate a caption below, then continue to Step 3 to publish to Instagram &amp; Facebook.
                                </p>
                            )}

                            <div className="mt-5">
                                <div className="mb-1.5 flex items-center justify-between">
                                    <label className="field-label mb-0">Reel Caption</label>
                                    <button
                                        type="button"
                                        disabled={writingAi}
                                        onClick={writeCaptionWithAi}
                                        className="inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-[var(--accent)] hover:underline"
                                    >
                                        {writingAi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                                        Write with AI
                                    </button>
                                </div>
                                <textarea rows={4} className="form-field" value={caption} onChange={(e) => setCaption(e.target.value)} />
                            </div>

                            {generating ? (
                                <div className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                                    <div className="flex items-center justify-between text-sm font-bold text-[var(--ink)]">
                                        <span className="flex items-center gap-2">
                                            <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
                                            Generating your 9:16 Reel...
                                        </span>
                                        <span>{renderProgress}%</span>
                                    </div>
                                    <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-[var(--border)]">
                                        <div
                                            className="h-full rounded-full bg-[linear-gradient(90deg,#1b4fd8,#38bdf8)] transition-all duration-200"
                                            style={{ width: `${renderProgress}%` }}
                                        />
                                    </div>
                                </div>
                            ) : null}

                            <div className="mt-6 flex flex-wrap justify-between gap-3 border-t border-[var(--border)] pt-5">
                                <button type="button" disabled={generating} onClick={() => setStep(1)} className="btn-secondary rounded-full">
                                    <ArrowLeft className="h-4 w-4" />
                                    Back
                                </button>
                                <button type="button" disabled={generating} onClick={handleGenerateAndContinue} className="btn-liquid">
                                    {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                                    {generating
                                        ? `Generating (${renderProgress}%)...`
                                        : sourceMode === "video"
                                            ? "Next: Publish Reel"
                                            : "Generate Reel & Continue"}
                                    <ArrowRight className="h-4 w-4" />
                                </button>
                            </div>
                        </section>

                        {/* Live 9:16 Preview Card */}
                        <aside className="dashboard-panel mx-auto h-fit w-full max-w-[320px] p-4">
                            <p className="mb-2 text-center text-xs font-bold uppercase tracking-[0.16em] text-[var(--accent)]">Live 9:16 Preview</p>
                            <div
                                className="relative aspect-[9/16] overflow-hidden rounded-[2rem] border border-[var(--border)] shadow-2xl"
                                style={{ background: activePalette.bg }}
                            >
                                {sourceMode === "video" && uploadedVideoUrl ? (
                                    <video src={uploadedVideoUrl} className="h-full w-full object-cover" muted autoPlay loop playsInline />
                                ) : previewProduct ? (
                                    <>
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                            src={previewProduct.cleaned_image_url || previewProduct.image_url}
                                            alt={productName(previewProduct)}
                                            className="h-full w-full object-cover"
                                        />
                                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-transparent to-slate-950/30" />
                                        {offerBadge.trim() ? (
                                            <span
                                                className="absolute left-4 top-5 rounded-full px-3 py-1 text-xs font-extrabold shadow"
                                                style={{ background: activePalette.badgeBg, color: activePalette.badgeText }}
                                            >
                                                {offerBadge.trim()}
                                            </span>
                                        ) : null}
                                        {hookText.trim() ? (
                                            <div className="absolute inset-x-4 top-16 rounded-2xl bg-slate-950/65 px-3.5 py-2.5 text-sm font-bold text-white backdrop-blur">
                                                {hookText.trim()}
                                            </div>
                                        ) : null}
                                        <div className="absolute inset-x-4 bottom-5">
                                            <p className="truncate text-lg font-extrabold text-white">{productName(previewProduct)}</p>
                                            {Number(previewProduct.price || 0) > 0 ? (
                                                <p className="text-base font-black" style={{ color: activePalette.accent }}>
                                                    {formatINR(previewProduct.price)}
                                                </p>
                                            ) : null}
                                            <p className="mt-1 text-xs font-bold text-white/90">{ctaText || "DM to order"}</p>
                                            {musicUrl ? (
                                                <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
                                                    <Volume2 className="h-3 w-3" /> {musicName}
                                                </p>
                                            ) : null}
                                        </div>
                                    </>
                                ) : null}
                            </div>
                        </aside>
                    </div>
                ) : null}

                {/* STEP 3: Publish to Instagram & Facebook */}
                {step === 3 ? (
                    <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
                        <aside className="dashboard-panel mx-auto h-fit w-full max-w-[320px] p-4">
                            <p className="mb-2 text-center text-xs font-bold uppercase tracking-[0.16em] text-[var(--accent)]">Generated Reel</p>
                            <div className="aspect-[9/16] overflow-hidden rounded-[2rem] border border-[var(--border)] bg-slate-950 shadow-2xl">
                                {finalVideoUrl ? (
                                    <video src={finalVideoUrl} controls playsInline className="h-full w-full object-cover" />
                                ) : null}
                            </div>
                            {finalVideoUrl ? (
                                <a
                                    href={finalVideoUrl}
                                    download="orva-reel.webm"
                                    className="btn-ghost btn-sm mt-3 w-full rounded-full"
                                >
                                    <Download className="h-4 w-4" />
                                    Download Video
                                </a>
                            ) : null}
                        </aside>

                        <section className="dashboard-panel p-5 sm:p-6">
                            <h2 className="text-xl font-bold text-[var(--ink)]">Step 3: Publish Reel to Instagram &amp; Facebook</h2>
                            <p className="mt-1 text-sm text-[var(--mid)]">Tap once to publish your Reel directly to your connected pages.</p>

                            <div className="mt-5 grid gap-3 sm:grid-cols-2">
                                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                                    <div className="flex items-center justify-between">
                                        <span className="font-bold text-[var(--ink)]">Instagram Reels</span>
                                        <span className={`dashboard-badge ${igConnected ? "badge-green" : "badge-warn"}`}>
                                            {igConnected ? "Connected" : "Not connected"}
                                        </span>
                                    </div>
                                    {!igConnected ? (
                                        <Link href="/dashboard/connections" className="mt-2 inline-block text-xs font-bold text-[var(--accent)] underline">
                                            Connect Instagram →
                                        </Link>
                                    ) : null}
                                </div>
                                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                                    <div className="flex items-center justify-between">
                                        <span className="font-bold text-[var(--ink)]">Facebook Reels</span>
                                        <span className={`dashboard-badge ${fbConnected ? "badge-green" : "badge-warn"}`}>
                                            {fbConnected ? "Connected" : "Not connected"}
                                        </span>
                                    </div>
                                    {!fbConnected ? (
                                        <Link href="/dashboard/connections" className="mt-2 inline-block text-xs font-bold text-[var(--accent)] underline">
                                            Connect Facebook →
                                        </Link>
                                    ) : null}
                                </div>
                            </div>

                            <div className="mt-5">
                                <label className="field-label">Final Caption</label>
                                <textarea rows={4} className="form-field" value={caption} onChange={(e) => setCaption(e.target.value)} />
                            </div>

                            <div className="mt-5 grid gap-3 sm:grid-cols-2">
                                <button
                                    type="button"
                                    disabled={Boolean(publishing)}
                                    onClick={() => publishReel(["instagram", "facebook"])}
                                    className="btn-liquid w-full sm:col-span-2"
                                >
                                    {publishing === "instagram,facebook" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                                    Publish Reel to Instagram &amp; Facebook
                                </button>
                                <button
                                    type="button"
                                    disabled={Boolean(publishing)}
                                    onClick={() => publishReel(["instagram"])}
                                    className="btn-secondary w-full rounded-full"
                                >
                                    {publishing === "instagram" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                                    Instagram Reel Only
                                </button>
                                <button
                                    type="button"
                                    disabled={Boolean(publishing)}
                                    onClick={() => publishReel(["facebook"])}
                                    className="btn-secondary w-full rounded-full"
                                >
                                    {publishing === "facebook" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                                    Facebook Reel Only
                                </button>
                            </div>

                            <div className="mt-4">
                                <ScheduleOnCalendarBox
                                    format="reel"
                                    title={selectedProducts[0] ? productName(selectedProducts[0]) : "ORVA Reel"}
                                    caption={caption.trim()}
                                    mediaUrl={finalVideoUrl}
                                    mediaKind="video"
                                    productId={selectedProducts[0]?.id || null}
                                    productIds={selectedProducts.map((p) => p.id)}
                                    price={Number(selectedProducts[0]?.price || 0)}
                                    igConnected={igConnected}
                                    fbConnected={fbConnected}
                                    onFeedback={setMessage}
                                />
                            </div>

                            {Object.keys(publishResults).length > 0 ? (
                                <div className="mt-5 grid gap-2.5">
                                    {Object.entries(publishResults).map(([channel, res]) => (
                                        <div
                                            key={channel}
                                            className={`flex items-start gap-2.5 rounded-2xl border p-3.5 text-sm ${
                                                res.ok
                                                    ? "border-emerald-300 bg-[var(--success-bg)] text-[var(--success)]"
                                                    : "border-red-300 bg-[var(--danger-bg)] text-[var(--danger)]"
                                            }`}
                                        >
                                            {res.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : null}
                                            <p>
                                                <strong className="capitalize">{channel}:</strong> {res.message}
                                            </p>
                                        </div>
                                    ))}
                                </div>
                            ) : null}

                            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
                                <button type="button" onClick={() => setStep(2)} className="btn-ghost rounded-full">
                                    <ArrowLeft className="h-4 w-4" />
                                    Back to Edit
                                </button>
                                <button type="button" onClick={copyCaption} className="btn-secondary rounded-full">
                                    <Copy className="h-4 w-4" />
                                    Copy Caption
                                </button>
                            </div>
                        </section>
                    </div>
                ) : null}
            </DashboardShell>
        </AuthGate>
    );
}
