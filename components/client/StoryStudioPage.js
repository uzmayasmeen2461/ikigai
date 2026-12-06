"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
    ArrowLeft,
    ArrowRight,
    Check,
    CheckCircle2,
    Download,
    ImagePlus,
    Loader2,
    Maximize2,
    Minimize2,
    Music,
    Send,
    Sparkles,
    Upload,
} from "lucide-react";
import { productName } from "../../app/lib/inventory";
import { formatINR } from "../../app/lib/pricing";
import { reelMusicLibrary } from "../../app/lib/reels";
import { getAuthToken } from "../../app/lib/supabase";
import { AuthGate } from "../AuthGate";
import { DashboardShell } from "../DashboardShell";
import { EmptyState, FeedbackMessage } from "../DashboardUI";
import { MusicPicker } from "./MusicPicker";
import { ScheduleOnCalendarBox } from "./ScheduleOnCalendarBox";

const storyTemplates = [
    {
        id: "new-arrival",
        name: "New Arrival",
        bg: "linear-gradient(160deg, #0f172a 0%, #1d4ed8 52%, #0284c7 100%)",
        canvasTop: "#0f172a",
        canvasBottom: "#1d4ed8",
        cardBg: "#ffffff",
        accent: "#7dd3fc",
        badgeBg: "#ffffff",
        badgeText: "#1b4fd8",
    },
    {
        id: "flash-deal",
        name: "Flash Offer",
        bg: "linear-gradient(160deg, #2e1065 0%, #9333ea 52%, #ec4899 100%)",
        canvasTop: "#2e1065",
        canvasBottom: "#db2777",
        cardBg: "#ffffff",
        accent: "#fde047",
        badgeBg: "#fde047",
        badgeText: "#1e1b4b",
    },
    {
        id: "festive-gold",
        name: "Festive Glow",
        bg: "linear-gradient(160deg, #271019 0%, #9a3412 52%, #d97706 100%)",
        canvasTop: "#271019",
        canvasBottom: "#b45309",
        cardBg: "#fffdf7",
        accent: "#fcd34d",
        badgeBg: "#fef3c7",
        badgeText: "#78350f",
    },
    {
        id: "minimal-dark",
        name: "Luxury Minimal",
        bg: "linear-gradient(160deg, #050811 0%, #111827 60%, #1f2937 100%)",
        canvasTop: "#050811",
        canvasBottom: "#1f2937",
        cardBg: "#111622",
        accent: "#e5c17b",
        badgeBg: "#e5c17b",
        badgeText: "#050811",
    },
];

const stickerPresets = ["New Arrival", "Limited Stock", "Today's Special", "Flat 20% OFF", "Best Seller"];
const ctaPresets = ["DM to Order", "Order on WhatsApp", "Tap to Inquire", "Visit Store Today"];

function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("Could not read file."));
        reader.readAsDataURL(file);
    });
}

function loadImage(src) {
    return new Promise((resolve, reject) => {
        const img = new window.Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("Could not load image."));
        img.src = src;
    });
}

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
        audio.onerror = () => reject(new Error("Could not load selected music."));
        audio.src = url;
    });
}

async function prepareAudioStream(canvas, audioUrl) {
    const canvasStream = canvas.captureStream(24);
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!audioUrl || !AudioContextClass) {
        return {
            stream: canvasStream,
            start: async () => {},
            stop: () => canvasStream.getTracks().forEach((t) => t.stop()),
        };
    }

    const audio = await loadAudioElement(audioUrl);
    const audioContext = new AudioContextClass();
    const source = audioContext.createMediaElementSource(audio);
    const gain = audioContext.createGain();
    const destination = audioContext.createMediaStreamDestination();
    gain.gain.value = 0.78;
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
            canvasStream.getTracks().forEach((t) => t.stop());
            stream.getTracks().forEach((t) => t.stop());
            audioContext.close().catch(() => {});
        },
    };
}

function drawStoryFrame(ctx, W, H, { img, title, price, badge, cta, template, showPrice, fitMode, musicName, motionProgress = 0 }) {
    const scaleFactor = W / 1080;

    // Background gradient
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, template.canvasTop);
    bgGrad.addColorStop(1, template.canvasBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle animated ambient glow
    const glowX = W * (0.3 + motionProgress * 0.4);
    const glowY = H * (0.22 + Math.sin(motionProgress * Math.PI) * 0.08);
    const rad = ctx.createRadialGradient(glowX, glowY, 20 * scaleFactor, glowX, glowY, 460 * scaleFactor);
    rad.addColorStop(0, "rgba(255,255,255,0.16)");
    rad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, W, H);

    // Product framed card
    const cardX = 86 * scaleFactor;
    const cardY = 290 * scaleFactor;
    const cardW = W - 172 * scaleFactor;
    const cardH = 1040 * scaleFactor;
    const cardR = 52 * scaleFactor;

    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.28)";
    ctx.shadowBlur = 36 * scaleFactor;
    ctx.shadowOffsetY = 18 * scaleFactor;
    ctx.fillStyle = template.cardBg;
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, cardR);
    ctx.fill();
    ctx.restore();

    if (img) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(cardX, cardY, cardW, cardH, cardR);
        ctx.clip();

        const pad = fitMode === "fit" ? 24 * scaleFactor : 0;
        const innerW = cardW - pad * 2;
        const innerH = cardH - pad * 2;
        const gentleZoom = 1 + motionProgress * 0.045;
        const baseScale = fitMode === "fill"
            ? Math.max(innerW / img.width, innerH / img.height)
            : Math.min(innerW / img.width, innerH / img.height);
        const s = baseScale * gentleZoom;
        const drawW = img.width * s;
        const drawH = img.height * s;
        ctx.drawImage(img, cardX + pad + (innerW - drawW) / 2, cardY + pad + (innerH - drawH) / 2, drawW, drawH);
        ctx.restore();
    }

    ctx.strokeStyle = "rgba(255,255,255,0.34)";
    ctx.lineWidth = 5 * scaleFactor;
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, cardR);
    ctx.stroke();

    // Top sticker pill
    if (badge) {
        ctx.fillStyle = template.badgeBg;
        const pillW = Math.min(760 * scaleFactor, (badge.length * 26 + 110) * scaleFactor);
        const pillH = 88 * scaleFactor;
        const pillX = (W - pillW) / 2;
        const pillY = 148 * scaleFactor;
        ctx.beginPath();
        ctx.roundRect(pillX, pillY, pillW, pillH, pillH / 2);
        ctx.fill();

        ctx.fillStyle = template.badgeText;
        ctx.font = `800 ${Math.round(38 * scaleFactor)}px Inter, system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText(badge.slice(0, 24), W / 2, pillY + 58 * scaleFactor);
    }

    // Product Title & Price
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 ${Math.round(60 * scaleFactor)}px Inter, system-ui, sans-serif`;
    ctx.fillText(String(title || "Featured Product").slice(0, 24), W / 2, 1455 * scaleFactor);

    if (showPrice && Number(price || 0) > 0) {
        ctx.fillStyle = template.accent;
        ctx.font = `900 ${Math.round(54 * scaleFactor)}px Inter, system-ui, sans-serif`;
        ctx.fillText(formatINR(price), W / 2, 1540 * scaleFactor);
    }

    // Bottom CTA pill
    if (cta) {
        const ctaW = 640 * scaleFactor;
        const ctaH = 102 * scaleFactor;
        const ctaX = (W - ctaW) / 2;
        const ctaY = 1615 * scaleFactor;
        ctx.fillStyle = "rgba(255,255,255,0.95)";
        ctx.beginPath();
        ctx.roundRect(ctaX, ctaY, ctaW, ctaH, ctaH / 2);
        ctx.fill();

        ctx.fillStyle = "#0f1923";
        ctx.font = `800 ${Math.round(38 * scaleFactor)}px Inter, system-ui, sans-serif`;
        ctx.fillText(cta.slice(0, 26), W / 2, ctaY + 64 * scaleFactor);
    }

    // Subtle music credit pill at very bottom
    if (musicName) {
        ctx.fillStyle = "rgba(255,255,255,0.16)";
        const mW = Math.min(540 * scaleFactor, (musicName.length * 18 + 110) * scaleFactor);
        const mH = 54 * scaleFactor;
        const mX = (W - mW) / 2;
        const mY = 1770 * scaleFactor;
        ctx.beginPath();
        ctx.roundRect(mX, mY, mW, mH, mH / 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.92)";
        ctx.font = `700 ${Math.round(24 * scaleFactor)}px Inter, system-ui, sans-serif`;
        ctx.fillText(`♪  ${musicName.slice(0, 26)}`, W / 2, mY + 35 * scaleFactor);
    }
    ctx.textAlign = "left";
}

async function renderStoryImageDataUrl(options) {
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext("2d");
    if (!ctx) return options.imageUrl;

    let img = null;
    try {
        img = await loadImage(options.imageUrl);
    } catch {
        return options.imageUrl;
    }

    drawStoryFrame(ctx, 1080, 1920, { ...options, img, motionProgress: 0 });
    return canvas.toDataURL("image/jpeg", 0.92);
}

async function renderAnimatedStoryVideoBlob(options, onProgress = () => {}) {
    if (typeof window === "undefined" || typeof window.MediaRecorder === "undefined") {
        throw new Error("Video Story rendering is not supported in this browser.");
    }

    const canvas = document.createElement("canvas");
    canvas.width = 720;
    canvas.height = 1280;
    const ctx = canvas.getContext("2d");
    if (!ctx || typeof canvas.captureStream !== "function") {
        throw new Error("Canvas recording is not supported in this browser.");
    }

    const img = await loadImage(options.imageUrl);
    const recording = await prepareAudioStream(canvas, options.musicUrl);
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

    const totalFrames = 144; // ~7.2 seconds smooth 9:16 video story with music
    for (let f = 0; f < totalFrames; f += 1) {
        const progress = f / (totalFrames - 1);
        drawStoryFrame(ctx, 720, 1280, { ...options, img, motionProgress: progress });
        onProgress(Math.min(90, Math.round((f / totalFrames) * 90)));
        await new Promise((resolve) => setTimeout(resolve, 48));
    }

    recorder.stop();
    const blob = await done;
    recording.stop();
    return blob;
}

export function StoryStudioPage() {
    const [step, setStep] = useState(1);
    const [products, setProducts] = useState([]);
    const [connections, setConnections] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedProduct, setSelectedProduct] = useState(null);
    const [customMedia, setCustomMedia] = useState(null); // { url, kind: 'image'|'video', file? }

    // Step 2 design & music state
    const [templateId, setTemplateId] = useState("new-arrival");
    const [fitMode, setFitMode] = useState("fit"); // uncropped default!
    const [badge, setBadge] = useState("New Arrival");
    const [cta, setCta] = useState("DM to Order");
    const [title, setTitle] = useState("");
    const [price, setPrice] = useState("");
    const [showPrice, setShowPrice] = useState(true);
    const [musicUrl, setMusicUrl] = useState(reelMusicLibrary[0].url);
    const [musicName, setMusicName] = useState(reelMusicLibrary[0].name);

    // Step 3 output & publish state
    const [renderedStoryUrl, setRenderedStoryUrl] = useState("");
    const [outputKind, setOutputKind] = useState("image"); // "image" | "video"
    const [rendering, setRendering] = useState(false);
    const [renderProgress, setRenderProgress] = useState(0);
    const [publishing, setPublishing] = useState("");
    const [results, setResults] = useState(null);
    const [message, setMessage] = useState({ type: "", text: "" });

    const activeTemplate = useMemo(
        () => storyTemplates.find((item) => item.id === templateId) || storyTemplates[0],
        [templateId]
    );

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

    const igConnected = connections.some((c) => c.channel === "instagram" && c.status === "connected");
    const fbConnected = connections.some((c) => c.channel === "facebook" && c.status === "connected");

    const sourceMediaUrl = customMedia?.url || selectedProduct?.cleaned_image_url || selectedProduct?.image_url || "";
    const mediaKind = customMedia?.kind || "image";

    const selectProduct = (product) => {
        setCustomMedia(null);
        setSelectedProduct(product);
        setTitle(productName(product));
        setPrice(String(product.price || ""));
        setMessage({ type: "", text: "" });
        setStep(2);
    };

    const handleUploadFile = async (event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        const isVideo = file.type.startsWith("video/");
        const url = isVideo ? URL.createObjectURL(file) : await readFileAsDataUrl(file);
        setSelectedProduct(null);
        setCustomMedia({ url, kind: isVideo ? "video" : "image", file });
        setTitle(file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "));
        setPrice("");
        setMessage({ type: "", text: "" });
        setStep(2);
    };

    const uploadVideoBlobToStorage = async (blob, label) => {
        const token = await getAuthToken();
        const formData = new FormData();
        const fileObj = blob instanceof File ? blob : new File([blob], `orva-story-${Date.now()}.webm`, { type: "video/webm" });
        formData.append("file", fileObj);
        formData.append("label", label || "orva-story");
        const res = await fetch("/api/reels/upload-video", {
            method: "POST",
            headers: { Authorization: `Bearer ${token}` },
            body: formData,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.url) throw new Error(data.error || "Could not upload Story video.");
        return data.url;
    };

    const goToStep3 = async () => {
        if (!sourceMediaUrl) {
            setMessage({ type: "error", text: "Choose a product or upload a photo first." });
            return;
        }
        setRendering(true);
        setRenderProgress(6);
        setMessage({ type: "", text: "" });
        try {
            if (mediaKind === "video") {
                setRenderProgress(40);
                let finalUrl = sourceMediaUrl;
                if (customMedia?.file) {
                    finalUrl = await uploadVideoBlobToStorage(customMedia.file, "story-video");
                }
                setRenderedStoryUrl(finalUrl);
                setOutputKind("video");
                setRenderProgress(100);
                setResults(null);
                setStep(3);
                return;
            }

            const renderOpts = {
                imageUrl: sourceMediaUrl,
                title,
                price,
                badge: badge.trim(),
                cta: cta.trim(),
                template: activeTemplate,
                showPrice,
                fitMode,
                musicUrl,
                musicName: musicUrl ? musicName : "",
            };

            if (musicUrl) {
                try {
                    const videoBlob = await renderAnimatedStoryVideoBlob(renderOpts, setRenderProgress);
                    setRenderProgress(95);
                    try {
                        const uploadedUrl = await uploadVideoBlobToStorage(videoBlob, "story-with-music");
                        setRenderedStoryUrl(uploadedUrl);
                    } catch {
                        setRenderedStoryUrl(URL.createObjectURL(videoBlob));
                        setMessage({ type: "warning", text: "Video Story with music generated locally for download. Cloud upload failed for direct publishing." });
                    }
                    setOutputKind("video");
                    setRenderProgress(100);
                    setResults(null);
                    setStep(3);
                    return;
                } catch {
                    // Graceful fallback to still Story image if browser lacks WebM recording
                    const imgFallback = await renderStoryImageDataUrl(renderOpts);
                    setRenderedStoryUrl(imgFallback);
                    setOutputKind("image");
                    setMessage({ type: "warning", text: "Rendered as a crisp Story image (your browser does not support video + audio recording)." });
                    setResults(null);
                    setStep(3);
                    return;
                }
            }

            // Silent Photo Story (instant HD 1080x1920 image)
            const output = await renderStoryImageDataUrl(renderOpts);
            setRenderedStoryUrl(output);
            setOutputKind("image");
            setRenderProgress(100);
            setResults(null);
            setStep(3);
        } catch (err) {
            setMessage({ type: "error", text: err?.message || "Could not prepare Story." });
        } finally {
            setRendering(false);
        }
    };

    const publishStory = async (channels) => {
        setPublishing(channels.join(","));
        setMessage({ type: "", text: "" });
        try {
            const token = await getAuthToken();
            const response = await fetch("/api/social/publish-story", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    mediaUrl: renderedStoryUrl || sourceMediaUrl,
                    mediaKind: outputKind,
                    caption: `${title}${price ? ` - ${formatINR(price)}` : ""} · ${cta}`.trim(),
                    channels,
                    productId: selectedProduct?.id || null,
                }),
            });
            const data = await response.json().catch(() => ({}));
            setResults(data.results || null);
            if (!response.ok && !data.ok) {
                setMessage({ type: "error", text: data.error || data.message || "Could not publish Story." });
                return;
            }
            setMessage({ type: "success", text: data.message || "Story published!" });
        } finally {
            setPublishing("");
        }
    };

    const downloadStory = () => {
        const src = renderedStoryUrl || sourceMediaUrl;
        if (!src) return;
        const a = document.createElement("a");
        a.href = src;
        a.download = outputKind === "video" ? "orva-story-with-music.webm" : "orva-story.jpg";
        a.click();
    };

    return (
        <AuthGate allowedRoles="client">
            <DashboardShell
                role="client"
                eyebrow="Story Studio"
                title="Create Stories with Music"
                description="Turn any product or photo into a vibrant 9:16 Story with background music and publish straight to Instagram & Facebook Stories."
            >
                <FeedbackMessage type={message.type} className="mb-5">{message.text}</FeedbackMessage>

                {/* 3-Step Visual Stepper */}
                <div className="mb-6 grid grid-cols-3 gap-2 rounded-2xl border border-[var(--border)] bg-[color:var(--liquid-glass)] p-2 shadow-sm backdrop-blur-xl sm:gap-3">
                    {[
                        { num: 1, label: "Pick Product" },
                        { num: 2, label: "Design & Music" },
                        { num: 3, label: "Publish Story" },
                    ].map((item) => {
                        const active = step === item.num;
                        const completed = step > item.num;
                        return (
                            <button
                                key={item.num}
                                type="button"
                                onClick={() => {
                                    if (item.num === 1) setStep(1);
                                    if (item.num === 2 && sourceMediaUrl) setStep(2);
                                    if (item.num === 3 && renderedStoryUrl) setStep(3);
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
                                <span className="truncate">{item.label}</span>
                            </button>
                        );
                    })}
                </div>

                {/* STEP 1: Pick Product or Upload */}
                {step === 1 ? (
                    <section className="dashboard-panel p-5 sm:p-6">
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                                <h2 className="text-xl font-bold text-[var(--ink)]">Step 1: Choose a product or upload a photo</h2>
                                <p className="mt-1 text-sm text-[var(--mid)]">
                                    Tap any product from your ORVA inventory to design a Story with music in seconds.
                                </p>
                            </div>
                            <label className="btn-liquid cursor-pointer">
                                <Upload className="h-4 w-4" />
                                Upload Photo / Video
                                <input type="file" accept="image/*,video/*" className="sr-only" onChange={handleUploadFile} />
                            </label>
                        </div>

                        {loading ? (
                            <div className="flex items-center gap-2 py-12 text-sm text-[var(--mid)]">
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Loading products...
                            </div>
                        ) : !products.length ? (
                            <EmptyState
                                icon={ImagePlus}
                                title="No product photos uploaded yet"
                                description="Upload product photos first, or tap Upload Photo / Video above to create a Story right now."
                                action={
                                    <div className="mt-5 flex justify-center">
                                        <Link href="/dashboard/upload-inventory/photos" className="btn-liquid">
                                            Upload Product Photos
                                        </Link>
                                    </div>
                                }
                                className="mt-5"
                            />
                        ) : (
                            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                                {products.map((product) => {
                                    const img = product.cleaned_image_url || product.image_url;
                                    return (
                                        <button
                                            key={product.id}
                                            type="button"
                                            onClick={() => selectProduct(product)}
                                            className="interactive-tile group cursor-pointer overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--white)] p-2 text-left"
                                        >
                                            <div className="aspect-square overflow-hidden rounded-xl bg-[var(--surface)] p-1">
                                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                                <img src={img} alt={productName(product)} className="h-full w-full rounded-lg object-contain transition duration-300 group-hover:scale-105" />
                                            </div>
                                            <p className="mt-2 truncate text-xs font-bold text-[var(--ink)]">{productName(product)}</p>
                                            <p className="text-xs font-semibold text-[var(--accent)]">{formatINR(product.price || 0)}</p>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </section>
                ) : null}

                {/* STEP 2: Style Story & Add Music */}
                {step === 2 ? (
                    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
                        <section className="dashboard-panel space-y-5 p-5 sm:p-6">
                            <div>
                                <h2 className="text-xl font-bold text-[var(--ink)]">Step 2: Style Story &amp; Add Music</h2>
                                <p className="mt-1 text-sm text-[var(--mid)]">Pick a Story look and soundtrack — adding music automatically turns your Story into an animated video Story!</p>
                            </div>

                            {mediaKind === "image" ? (
                                <>
                                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                        {storyTemplates.map((tpl) => {
                                            const active = tpl.id === templateId;
                                            return (
                                                <button
                                                    key={tpl.id}
                                                    type="button"
                                                    onClick={() => setTemplateId(tpl.id)}
                                                    className={`cursor-pointer overflow-hidden rounded-2xl border-2 p-2.5 text-left transition ${
                                                        active ? "border-[var(--accent)] shadow-md" : "border-[var(--border)]"
                                                    }`}
                                                >
                                                    <div className="h-12 rounded-xl" style={{ background: tpl.bg }} />
                                                    <p className="mt-2 text-xs font-bold text-[var(--ink)]">{tpl.name}</p>
                                                </button>
                                            );
                                        })}
                                    </div>

                                    {/* Framing toggle so products are never zoomed awkwardly */}
                                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
                                        <span className="text-xs font-bold uppercase tracking-wider text-[var(--ink3)]">Image Framing</span>
                                        <div className="flex gap-2">
                                            <button
                                                type="button"
                                                onClick={() => setFitMode("fit")}
                                                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition ${fitMode === "fit" ? "bg-[var(--accent)] text-white" : "border border-[var(--border)] bg-[var(--white)] text-[var(--ink)]"}`}
                                            >
                                                <Minimize2 className="h-3.5 w-3.5" /> Fit Full (No Crop)
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setFitMode("fill")}
                                                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition ${fitMode === "fill" ? "bg-[var(--accent)] text-white" : "border border-[var(--border)] bg-[var(--white)] text-[var(--ink)]"}`}
                                            >
                                                <Maximize2 className="h-3.5 w-3.5" /> Fill Frame
                                            </button>
                                        </div>
                                    </div>

                                    {/* Curated & Custom Music Picker */}
                                    <MusicPicker
                                        selectedUrl={musicUrl}
                                        selectedName={musicName}
                                        onChange={({ url, name }) => {
                                            setMusicUrl(url);
                                            setMusicName(name);
                                        }}
                                        onFeedback={setMessage}
                                        label="Story Music (Recommended)"
                                        helper="Choose from 12 curated tracks or upload your own MP3/M4A. Adding music creates an animated 9:16 Video Story."
                                    />

                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <div>
                                            <label className="field-label">Product / Headline</label>
                                            <input className="form-field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Product title" />
                                        </div>
                                        <div>
                                            <label className="field-label">Price (₹)</label>
                                            <input className="form-field" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ""))} placeholder="1299" />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="field-label">Top Sticker</label>
                                        <div className="mb-2 flex flex-wrap gap-1.5">
                                            {stickerPresets.map((preset) => (
                                                <button
                                                    key={preset}
                                                    type="button"
                                                    onClick={() => setBadge(preset)}
                                                    className={`cursor-pointer rounded-full px-3 py-1 text-xs font-bold transition ${badge === preset ? "bg-[var(--accent)] text-white" : "bg-[var(--surface)] text-[var(--mid)] hover:text-[var(--ink)]"}`}
                                                >
                                                    {preset}
                                                </button>
                                            ))}
                                        </div>
                                        <input className="form-field" value={badge} onChange={(e) => setBadge(e.target.value)} placeholder="e.g. New Arrival" />
                                    </div>

                                    <div>
                                        <label className="field-label">Call to Action Button</label>
                                        <div className="mb-2 flex flex-wrap gap-1.5">
                                            {ctaPresets.map((preset) => (
                                                <button
                                                    key={preset}
                                                    type="button"
                                                    onClick={() => setCta(preset)}
                                                    className={`cursor-pointer rounded-full px-3 py-1 text-xs font-bold transition ${cta === preset ? "bg-[var(--accent)] text-white" : "bg-[var(--surface)] text-[var(--mid)] hover:text-[var(--ink)]"}`}
                                                >
                                                    {preset}
                                                </button>
                                            ))}
                                        </div>
                                        <input className="form-field" value={cta} onChange={(e) => setCta(e.target.value)} placeholder="DM to Order" />
                                    </div>

                                    <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm font-semibold text-[var(--ink)]">
                                        <input type="checkbox" className="h-4 w-4 accent-blue-700" checked={showPrice} onChange={(e) => setShowPrice(e.target.checked)} />
                                        Display price on Story
                                    </label>
                                </>
                            ) : (
                                <p className="rounded-2xl bg-[var(--accent-light)] p-4 text-sm text-[var(--accent)]">
                                    Video Story selected! Tap Next to upload &amp; publish your video straight to Instagram &amp; Facebook Stories.
                                </p>
                            )}

                            {rendering ? (
                                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                                    <div className="flex items-center justify-between text-sm font-bold text-[var(--ink)]">
                                        <span className="flex items-center gap-2">
                                            <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
                                            {musicUrl && mediaKind === "image" ? "Creating animated Video Story with music..." : "Preparing your Story..."}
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

                            <div className="flex flex-wrap justify-between gap-3 border-t border-[var(--border)] pt-4">
                                <button type="button" disabled={rendering} onClick={() => setStep(1)} className="btn-secondary rounded-full">
                                    <ArrowLeft className="h-4 w-4" />
                                    Change Media
                                </button>
                                <button type="button" disabled={rendering} onClick={goToStep3} className="btn-liquid">
                                    {rendering ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                                    {rendering
                                        ? `Rendering (${renderProgress}%)...`
                                        : musicUrl && mediaKind === "image"
                                            ? "Generate Video Story with Music"
                                            : "Next: Publish Story"}
                                    <ArrowRight className="h-4 w-4" />
                                </button>
                            </div>
                        </section>

                        {/* Live 9:16 Story Preview */}
                        <aside className="dashboard-panel mx-auto h-fit w-full max-w-[320px] p-4">
                            <p className="mb-2 text-center text-xs font-bold uppercase tracking-[0.16em] text-[var(--accent)]">9:16 Story Preview</p>
                            <div
                                className="relative flex aspect-[9/16] flex-col items-center justify-between overflow-hidden rounded-[2rem] p-5 text-center shadow-2xl"
                                style={{ background: activeTemplate.bg }}
                            >
                                <div className="flex w-full gap-1">
                                    <span className="h-1 flex-1 rounded-full bg-white/90" />
                                    <span className="h-1 flex-1 rounded-full bg-white/30" />
                                </div>

                                {badge.trim() ? (
                                    <span
                                        className="rounded-full px-4 py-1.5 text-xs font-extrabold shadow-lg"
                                        style={{ background: activeTemplate.badgeBg, color: activeTemplate.badgeText }}
                                    >
                                        {badge.trim()}
                                    </span>
                                ) : <span />}

                                <div
                                    className="my-2 aspect-[4/5] w-full overflow-hidden rounded-3xl border-2 border-white/30 shadow-xl"
                                    style={{ background: activeTemplate.cardBg, padding: fitMode === "fit" ? "8px" : "0px" }}
                                >
                                    {mediaKind === "video" ? (
                                        <video src={sourceMediaUrl} className="h-full w-full rounded-2xl object-cover" autoPlay muted loop playsInline />
                                    ) : (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                            src={sourceMediaUrl}
                                            alt={title}
                                            className={`h-full w-full rounded-2xl ${fitMode === "fill" ? "object-cover" : "object-contain"}`}
                                        />
                                    )}
                                </div>

                                <div className="w-full">
                                    <p className="truncate text-lg font-extrabold text-white">{title || "Featured Pick"}</p>
                                    {showPrice && Number(price || 0) > 0 ? (
                                        <p className="text-base font-black" style={{ color: activeTemplate.accent }}>
                                            {formatINR(price)}
                                        </p>
                                    ) : null}
                                    {cta.trim() ? (
                                        <span className="mt-2 inline-block w-full rounded-full bg-white/95 py-2 text-xs font-extrabold text-slate-950 shadow-lg">
                                            {cta.trim()}
                                        </span>
                                    ) : null}
                                    {musicUrl && mediaKind === "image" ? (
                                        <span className="mt-2 inline-flex max-w-full items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-white backdrop-blur">
                                            <Music className="h-3 w-3 shrink-0" />
                                            <span className="truncate">{musicName || "Custom Music"}</span>
                                        </span>
                                    ) : null}
                                </div>
                            </div>
                        </aside>
                    </div>
                ) : null}

                {/* STEP 3: Publish Story */}
                {step === 3 ? (
                    <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
                        <aside className="dashboard-panel mx-auto h-fit w-full max-w-[320px] p-4">
                            <p className="mb-2 text-center text-xs font-bold uppercase tracking-[0.16em] text-[var(--accent)]">
                                {outputKind === "video" ? "Final Video Story (With Audio)" : "Final 9:16 Story"}
                            </p>
                            <div className="aspect-[9/16] overflow-hidden rounded-[2rem] border border-[var(--border)] bg-slate-950 shadow-2xl">
                                {outputKind === "video" ? (
                                    <video src={renderedStoryUrl || sourceMediaUrl} className="h-full w-full object-cover" controls autoPlay loop playsInline />
                                ) : (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={renderedStoryUrl || sourceMediaUrl} alt="Final Story" className="h-full w-full object-contain" />
                                )}
                            </div>
                            <button type="button" onClick={downloadStory} className="btn-ghost btn-sm mt-3 w-full rounded-full">
                                <Download className="h-4 w-4" />
                                {outputKind === "video" ? "Download Video Story" : "Download Story Image"}
                            </button>
                        </aside>

                        <section className="dashboard-panel p-5 sm:p-6">
                            <h2 className="text-xl font-bold text-[var(--ink)]">Step 3: Publish Story to Instagram &amp; Facebook</h2>
                            <p className="mt-1 text-sm text-[var(--mid)]">
                                {outputKind === "video"
                                    ? "Your animated Story with music is ready! Tap once to publish to Instagram & Facebook Stories."
                                    : "Tap once to publish directly to your connected Story feed."}
                            </p>

                            <div className="mt-5 grid gap-3 sm:grid-cols-2">
                                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                                    <div className="flex items-center justify-between">
                                        <span className="font-bold text-[var(--ink)]">Instagram Story</span>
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
                                        <span className="font-bold text-[var(--ink)]">Facebook Story</span>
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

                            <div className="mt-6 grid gap-3 sm:grid-cols-2">
                                <button
                                    type="button"
                                    disabled={Boolean(publishing)}
                                    onClick={() => publishStory(["instagram", "facebook"])}
                                    className="btn-liquid w-full sm:col-span-2"
                                >
                                    {publishing === "instagram,facebook" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                                    Publish Story to Instagram &amp; Facebook
                                </button>
                                <button
                                    type="button"
                                    disabled={Boolean(publishing)}
                                    onClick={() => publishStory(["instagram"])}
                                    className="btn-secondary w-full rounded-full"
                                >
                                    {publishing === "instagram" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                                    Instagram Story Only
                                </button>
                                <button
                                    type="button"
                                    disabled={Boolean(publishing)}
                                    onClick={() => publishStory(["facebook"])}
                                    className="btn-secondary w-full rounded-full"
                                >
                                    {publishing === "facebook" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                                    Facebook Story Only
                                </button>
                            </div>

                            <div className="mt-4">
                                <ScheduleOnCalendarBox
                                    format="story"
                                    title={title || "Scheduled Story"}
                                    caption={`${title}${price ? ` - ${formatINR(price)}` : ""} · ${cta}`.trim()}
                                    mediaUrl={renderedStoryUrl || sourceMediaUrl}
                                    mediaKind={outputKind}
                                    productId={selectedProduct?.id || null}
                                    price={Number(price || 0)}
                                    igConnected={igConnected}
                                    fbConnected={fbConnected}
                                    onFeedback={setMessage}
                                />
                            </div>

                            {results ? (
                                <div className="mt-5 grid gap-2.5">
                                    {Object.entries(results).map(([channel, res]) => (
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

                            <div className="mt-6 border-t border-[var(--border)] pt-4">
                                <button type="button" onClick={() => setStep(2)} className="btn-ghost rounded-full">
                                    <ArrowLeft className="h-4 w-4" />
                                    Back to Story Design &amp; Music
                                </button>
                            </div>
                        </section>
                    </div>
                ) : null}
            </DashboardShell>
        </AuthGate>
    );
}
