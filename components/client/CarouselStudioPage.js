"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
    ArrowLeft,
    ArrowRight,
    Check,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Copy,
    Download,
    ImagePlus,
    Layers,
    Loader2,
    Maximize2,
    Minimize2,
    Music,
    Send,
    SlidersHorizontal,
    Sparkles,
    Trash2,
    Upload,
} from "lucide-react";
import { productName } from "../../app/lib/inventory";
import { formatINR } from "../../app/lib/pricing";
import { getAuthToken } from "../../app/lib/supabase";
import { uploadVideoFileDirect } from "../../app/lib/uploadMediaClient";
import { AuthGate } from "../AuthGate";
import { DashboardShell } from "../DashboardShell";
import { EmptyState, FeedbackMessage } from "../DashboardUI";
import { MusicPicker } from "./MusicPicker";
import { ScheduleOnCalendarBox } from "./ScheduleOnCalendarBox";

const carouselTemplates = [
    {
        id: "studio-gallery",
        name: "Studio Gallery",
        tag: "Brand Favourite",
        desc: "Clean warm-white studio frame showing 100% of the product with zero cropping.",
        layout: "framed",
        bg: "#f7f5f0",
        bgGradient: ["#fbfaf7", "#efeae0"],
        frameBg: "#ffffff",
        frameBorder: "#e4dfd5",
        textColor: "#141923",
        subTextColor: "#5c6675",
        accent: "#1b4fd8",
        chipBg: "#141923",
        chipText: "#ffffff",
        swatch: "linear-gradient(135deg,#fbfaf7,#e6dfd2)",
    },
    {
        id: "soft-blur",
        name: "Ambient Blur",
        tag: "Best for Phone Photos",
        desc: "Soft blurred color backdrop behind your crisp, uncropped full product photo.",
        layout: "blur-backdrop",
        bg: "#0f172a",
        bgGradient: ["#0f172a", "#1e293b"],
        frameBg: "#0f172a",
        frameBorder: "rgba(255,255,255,0.28)",
        textColor: "#ffffff",
        subTextColor: "rgba(255,255,255,0.8)",
        accent: "#7dd3fc",
        chipBg: "rgba(255,255,255,0.92)",
        chipText: "#0f1923",
        swatch: "linear-gradient(135deg,#334155,#38bdf8)",
    },
    {
        id: "editorial-split",
        name: "Editorial Split",
        tag: "Catalog Clean",
        desc: "Full uncropped product showcase on top with a sleek solid brand info footer.",
        layout: "split-footer",
        bg: "#f1f5f9",
        bgGradient: ["#f8fafc", "#e2e8f0"],
        frameBg: "#ffffff",
        footerBg: "#0f1923",
        frameBorder: "#dbe4ee",
        textColor: "#ffffff",
        subTextColor: "#cbd5e1",
        accent: "#60a5fa",
        chipBg: "#1b4fd8",
        chipText: "#ffffff",
        swatch: "linear-gradient(180deg,#f8fafc 60%,#0f1923 60%)",
    },
    {
        id: "brand-offer",
        name: "Bold Offer",
        tag: "High Conversion",
        desc: "Deep navy-blue brand stage with luminous frame and bold offer badge.",
        layout: "framed",
        bg: "#0b1936",
        bgGradient: ["#0a1730", "#173673"],
        frameBg: "#0f2147",
        frameBorder: "rgba(147,197,253,0.34)",
        textColor: "#ffffff",
        subTextColor: "#bfdbfe",
        accent: "#7dd3fc",
        chipBg: "#2563eb",
        chipText: "#ffffff",
        swatch: "linear-gradient(135deg,#0a1730,#2563eb)",
    },
    {
        id: "festive-gold",
        name: "Festive Lookbook",
        tag: "Seasonal",
        desc: "Rich warm velvet canvas with champagne gold hairline border and warm glow.",
        layout: "framed",
        bg: "#261019",
        bgGradient: ["#2d121d", "#451a24"],
        frameBg: "#1c0b12",
        frameBorder: "rgba(251,191,36,0.42)",
        textColor: "#fffbeb",
        subTextColor: "#fde68a",
        accent: "#fbbf24",
        chipBg: "#f59e0b",
        chipText: "#1f1206",
        swatch: "linear-gradient(135deg,#3b1522,#f59e0b)",
    },
    {
        id: "luxury-obsidian",
        name: "Luxury Obsidian",
        tag: "Premium Brand",
        desc: "Matte charcoal gallery canvas with fine gold framing for jewellery & fashion.",
        layout: "framed",
        bg: "#090c12",
        bgGradient: ["#090c12", "#161b26"],
        frameBg: "#10141d",
        frameBorder: "rgba(214,184,106,0.45)",
        textColor: "#ffffff",
        subTextColor: "#d6d3d1",
        accent: "#e5c17b",
        chipBg: "#e5c17b",
        chipText: "#090c12",
        swatch: "linear-gradient(135deg,#090c12,#e5c17b)",
    },
];

const aspectRatios = [
    { id: "portrait", label: "4:5 Portrait", hint: "Best for IG Feed", width: 1080, height: 1350, cssAspect: "aspect-[4/5]" },
    { id: "square", label: "1:1 Square", hint: "Classic Grid", width: 1080, height: 1080, cssAspect: "aspect-square" },
];

function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("Could not read photo."));
        reader.readAsDataURL(file);
    });
}

function loadImage(src) {
    return new Promise((resolve, reject) => {
        const img = new window.Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("Could not load slide image."));
        img.src = src;
    });
}

function drawImageFitted(ctx, image, boxX, boxY, boxW, boxH, fitMode, zoomPercent) {
    const zoom = Math.max(0.75, Math.min(1.4, Number(zoomPercent || 100) / 100));
    const baseScale = fitMode === "fill"
        ? Math.max(boxW / image.width, boxH / image.height)
        : Math.min(boxW / image.width, boxH / image.height);
    const scale = baseScale * zoom;
    const drawW = image.width * scale;
    const drawH = image.height * scale;
    const drawX = boxX + (boxW - drawW) / 2;
    const drawY = boxY + (boxH - drawH) / 2;
    ctx.drawImage(image, drawX, drawY, drawW, drawH);
}

async function renderCarouselSlideToDataUrl(
    slide,
    template,
    { showPrice, badgeText, slideIndex, totalSlides, fitMode = "fit", zoom = 100, ratio = aspectRatios[0] }
) {
    const W = ratio.width;
    const H = ratio.height;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return slide.imageUrl;

    let image;
    try {
        image = await loadImage(slide.imageUrl);
    } catch {
        return slide.imageUrl;
    }

    // 1. Background
    if (template.layout === "blur-backdrop") {
        ctx.save();
        ctx.filter = "blur(38px) brightness(0.62) saturate(1.25)";
        const coverScale = Math.max(W / image.width, H / image.height) * 1.15;
        const cw = image.width * coverScale;
        const ch = image.height * coverScale;
        ctx.drawImage(image, (W - cw) / 2, (H - ch) / 2, cw, ch);
        ctx.restore();

        const overlay = ctx.createLinearGradient(0, 0, 0, H);
        overlay.addColorStop(0, "rgba(10,16,30,0.28)");
        overlay.addColorStop(1, "rgba(10,16,30,0.72)");
        ctx.fillStyle = overlay;
        ctx.fillRect(0, 0, W, H);
    } else {
        const bgGrad = ctx.createLinearGradient(0, 0, W, H);
        bgGrad.addColorStop(0, template.bgGradient[0]);
        bgGrad.addColorStop(1, template.bgGradient[1]);
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, W, H);
    }

    // 2. Product Showcase Area
    if (template.layout === "split-footer") {
        const footerH = showPrice ? Math.round(H * 0.21) : Math.round(H * 0.11);
        const pad = 44;
        const imgBoxX = pad;
        const imgBoxY = pad + (badgeText ? 68 : 0);
        const imgBoxW = W - pad * 2;
        const imgBoxH = H - footerH - imgBoxY - 28;

        ctx.save();
        ctx.beginPath();
        ctx.roundRect(imgBoxX, imgBoxY, imgBoxW, imgBoxH, 28);
        ctx.fillStyle = template.frameBg;
        ctx.fill();
        ctx.clip();
        drawImageFitted(ctx, image, imgBoxX + 12, imgBoxY + 12, imgBoxW - 24, imgBoxH - 24, fitMode, zoom);
        ctx.restore();

        ctx.strokeStyle = template.frameBorder;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(imgBoxX, imgBoxY, imgBoxW, imgBoxH, 28);
        ctx.stroke();

        // Solid editorial footer
        ctx.fillStyle = template.footerBg;
        ctx.fillRect(0, H - footerH, W, footerH);

        if (showPrice) {
            ctx.fillStyle = template.textColor;
            ctx.font = "800 46px Inter, system-ui, sans-serif";
            ctx.fillText(String(slide.title || "Featured Pick").slice(0, 28), 52, H - footerH + 92);

            if (Number(slide.price || 0) > 0) {
                ctx.fillStyle = template.accent;
                ctx.font = "800 42px Inter, system-ui, sans-serif";
                ctx.fillText(formatINR(slide.price), 52, H - footerH + 158);
            }
        }

        // Subtle swipe hint on right of footer
        ctx.fillStyle = "rgba(255,255,255,0.65)";
        ctx.font = "700 26px Inter, system-ui, sans-serif";
        ctx.textAlign = "right";
        ctx.fillText(slideIndex < totalSlides - 1 ? "Swipe →" : "DM to Order", W - 52, H - 52);
        ctx.textAlign = "left";
    } else {
        // Framed Gallery / Blur Backdrop / Brand Offer / Festive / Luxury
        const padX = 56;
        const topReserved = 118;
        const bottomReserved = showPrice ? 215 : 88;
        const boxX = padX;
        const boxY = topReserved;
        const boxW = W - padX * 2;
        const boxH = H - topReserved - bottomReserved;

        // Soft studio shadow behind product frame
        ctx.save();
        ctx.shadowColor = "rgba(10, 18, 32, 0.22)";
        ctx.shadowBlur = 36;
        ctx.shadowOffsetY = 16;
        ctx.fillStyle = template.layout === "blur-backdrop" ? "rgba(255,255,255,0.08)" : template.frameBg;
        ctx.beginPath();
        ctx.roundRect(boxX, boxY, boxW, boxH, 34);
        ctx.fill();
        ctx.restore();

        // Draw full product cleanly clipped inside frame
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(boxX, boxY, boxW, boxH, 34);
        ctx.clip();
        const innerPad = fitMode === "fit" ? 18 : 0;
        drawImageFitted(ctx, image, boxX + innerPad, boxY + innerPad, boxW - innerPad * 2, boxH - innerPad * 2, fitMode, zoom);
        ctx.restore();

        ctx.strokeStyle = template.frameBorder;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(boxX, boxY, boxW, boxH, 34);
        ctx.stroke();

        // Bottom info area
        if (showPrice) {
            const textBaseY = boxY + boxH + 78;
            ctx.fillStyle = template.textColor;
            ctx.font = "800 48px Inter, system-ui, sans-serif";
            ctx.fillText(String(slide.title || "Featured Pick").slice(0, 26), padX, textBaseY);

            if (Number(slide.price || 0) > 0) {
                ctx.fillStyle = template.accent;
                ctx.font = "800 44px Inter, system-ui, sans-serif";
                ctx.fillText(formatINR(slide.price), padX, textBaseY + 64);
            }

            ctx.fillStyle = template.subTextColor;
            ctx.font = "700 26px Inter, system-ui, sans-serif";
            ctx.textAlign = "right";
            ctx.fillText(slideIndex < totalSlides - 1 ? "Swipe →" : "DM to Order", W - padX, textBaseY + 60);
            ctx.textAlign = "left";
        }
    }

    // 3. Top Header Row: Offer Badge (left) + Slide Number Pill (right)
    if (badgeText) {
        ctx.fillStyle = template.chipBg;
        const badgeW = Math.min(480, badgeText.length * 18 + 68);
        ctx.beginPath();
        ctx.roundRect(52, 38, badgeW, 56, 28);
        ctx.fill();
        ctx.fillStyle = template.chipText;
        ctx.font = "800 26px Inter, system-ui, sans-serif";
        ctx.fillText(badgeText.slice(0, 24), 84, 75);
    }

    const pillBg = template.id === "studio-gallery" ? "rgba(20, 25, 35, 0.85)" : "rgba(15, 25, 35, 0.72)";
    ctx.fillStyle = pillBg;
    ctx.beginPath();
    ctx.roundRect(W - 178, 38, 126, 54, 27);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 26px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`${slideIndex + 1} / ${totalSlides}`, W - 115, 74);
    ctx.textAlign = "left";

    return canvas.toDataURL("image/jpeg", 0.92);
}

function buildDefaultCaption(slides = []) {
    const lines = slides
        .slice(0, 5)
        .map((s, idx) => `${idx + 1}. ${s.title}${Number(s.price || 0) > 0 ? ` — ${formatINR(s.price)}` : ""}`);
    return [
        "Swipe through our latest collection ✨",
        ...lines,
        "",
        "DM us to order or ask for availability!",
        "#NewCollection #ShopLocal #SmallBusiness #ORVA",
    ].join("\n");
}

async function renderMusicalCarouselVideoBlob(slideUrls = [], musicUrl = "", ratio = aspectRatios[0], onProgress = () => {}) {
    if (typeof window === "undefined" || typeof window.MediaRecorder === "undefined") {
        throw new Error("Video rendering is not supported in this browser.");
    }
    const loadedImgs = [];
    for (const src of slideUrls) {
        try {
            loadedImgs.push(await loadImage(src));
        } catch {
            // skip unreadable slide
        }
    }
    if (!loadedImgs.length) throw new Error("No slides available for musical carousel.");

    const W = ratio.id === "square" ? 720 : 720;
    const H = ratio.id === "square" ? 720 : 900;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable.");

    const secondsPerSlide = 2.2;
    const totalSeconds = Math.max(4.5, Math.min(20, loadedImgs.length * secondsPerSlide));
    const totalMs = totalSeconds * 1000;

    const canvasStream = canvas.captureStream(30);
    let audioCtx = null;
    let audioSource = null;
    const tracks = [...canvasStream.getVideoTracks()];

    if (musicUrl) {
        try {
            const res = await fetch(musicUrl);
            if (res.ok) {
                const buf = await res.arrayBuffer();
                const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
                audioCtx = new AudioContextCtor();
                const decoded = await audioCtx.decodeAudioData(buf);
                const dest = audioCtx.createMediaStreamDestination();
                audioSource = audioCtx.createBufferSource();
                audioSource.buffer = decoded;
                audioSource.loop = true;
                const gain = audioCtx.createGain();
                gain.gain.setValueAtTime(0.85, audioCtx.currentTime);
                gain.gain.setValueAtTime(0.85, audioCtx.currentTime + Math.max(0.5, totalSeconds - 1.0));
                gain.gain.linearRampToValueAtTime(0.01, audioCtx.currentTime + totalSeconds);
                audioSource.connect(gain);
                gain.connect(dest);
                tracks.push(...dest.stream.getAudioTracks());
            }
        } catch {
            // Continue silently if audio decode fails
        }
    }

    const combined = new MediaStream(tracks);
    const mimeCandidates = [
        "video/mp4;codecs=avc1,mp4a.40.2",
        "video/mp4",
        "video/webm;codecs=vp9,opus",
        "video/webm;codecs=vp8,opus",
        "video/webm",
    ];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";
    const recorder = mimeType
        ? new MediaRecorder(combined, { mimeType, videoBitsPerSecond: 2_800_000 })
        : new MediaRecorder(combined);

    const chunks = [];
    recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const donePromise = new Promise((resolve, reject) => {
        recorder.onstop = () => {
            if (audioSource) {
                try { audioSource.stop(); } catch { /* noop */ }
            }
            if (audioCtx) {
                audioCtx.close().catch(() => null);
            }
            resolve(new Blob(chunks, { type: mimeType || "video/webm" }));
        };
        recorder.onerror = (err) => reject(err?.error || new Error("Recording failed."));
    });

    const startTime = performance.now();
    recorder.start(250);
    if (audioSource) audioSource.start();

    await new Promise((resolve) => {
        const tick = (now) => {
            const elapsed = now - startTime;
            const p = Math.min(1, elapsed / totalMs);
            onProgress(Math.round(p * 100));

            const slideFloat = (elapsed / 1000) / secondsPerSlide;
            const currentIdx = Math.min(loadedImgs.length - 1, Math.floor(slideFloat));
            const nextIdx = Math.min(loadedImgs.length - 1, currentIdx + 1);
            const localFrac = slideFloat - currentIdx;

            ctx.fillStyle = "#0f172a";
            ctx.fillRect(0, 0, W, H);

            // Smooth slide-left transition during the last 0.35s of each slide
            const transStart = 0.82;
            if (localFrac > transStart && nextIdx !== currentIdx) {
                const t = (localFrac - transStart) / (1 - transStart);
                const eased = t * t * (3 - 2 * t);
                const offset = eased * W;
                ctx.drawImage(loadedImgs[currentIdx], -offset, 0, W, H);
                ctx.drawImage(loadedImgs[nextIdx], W - offset, 0, W, H);
            } else {
                ctx.drawImage(loadedImgs[currentIdx], 0, 0, W, H);
            }

            if (elapsed < totalMs) {
                requestAnimationFrame(tick);
            } else {
                resolve();
            }
        };
        requestAnimationFrame(tick);
    });

    recorder.stop();
    return donePromise;
}

export function CarouselStudioPage() {
    const [step, setStep] = useState(1);
    const [products, setProducts] = useState([]);
    const [connections, setConnections] = useState([]);
    const [loading, setLoading] = useState(true);
    const [slides, setSlides] = useState([]);

    // Step 2 brand template, music & framing controls
    const [templateId, setTemplateId] = useState("studio-gallery");
    const [ratioId, setRatioId] = useState("portrait");
    const [fitMode, setFitMode] = useState("fit"); // "fit" (uncropped default!) | "fill"
    const [zoom, setZoom] = useState(100);
    const [showPrice, setShowPrice] = useState(true);
    const [badgeText, setBadgeText] = useState("New Arrival");
    const [caption, setCaption] = useState("");
    const [musicUrl, setMusicUrl] = useState("");
    const [musicName, setMusicName] = useState("");
    const [showMoreOptions, setShowMoreOptions] = useState(false);
    const [previewIndex, setPreviewIndex] = useState(0);

    // Step 3 export & publish
    const [preparedSlides, setPreparedSlides] = useState([]);
    const [musicalVideoUrl, setMusicalVideoUrl] = useState("");
    const [renderProgress, setRenderProgress] = useState(0);
    const [preparing, setPreparing] = useState(false);
    const [publishing, setPublishing] = useState("");
    const [results, setResults] = useState(null);
    const [message, setMessage] = useState({ type: "", text: "" });

    const activeTemplate = useMemo(
        () => carouselTemplates.find((item) => item.id === templateId) || carouselTemplates[0],
        [templateId]
    );
    const activeRatio = useMemo(
        () => aspectRatios.find((item) => item.id === ratioId) || aspectRatios[0],
        [ratioId]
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
            const withImages = (invData.products || []).filter((p) => p.cleaned_image_url || p.image_url);
            setProducts(withImages);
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

    const toggleProduct = (product) => {
        setMessage({ type: "", text: "" });
        setSlides((current) => {
            const exists = current.some((item) => item.productId === product.id);
            if (exists) return current.filter((item) => item.productId !== product.id);
            if (current.length >= 10) {
                setMessage({ type: "warning", text: "Carousels support up to 10 slides." });
                return current;
            }
            return [
                ...current,
                {
                    id: `prod-${product.id}`,
                    productId: product.id,
                    title: productName(product),
                    price: Number(product.price || 0),
                    imageUrl: product.cleaned_image_url || product.image_url,
                },
            ];
        });
    };

    const handleUploadPhotos = async (event) => {
        const files = Array.from(event.target.files || []).filter((f) => f.type.startsWith("image/"));
        event.target.value = "";
        if (!files.length) return;
        const added = await Promise.all(
            files.slice(0, Math.max(0, 10 - slides.length)).map(async (file, idx) => ({
                id: `upload-${Date.now()}-${idx}`,
                productId: null,
                title: file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim() || `Slide ${slides.length + idx + 1}`,
                price: 0,
                imageUrl: await readFileAsDataUrl(file),
            }))
        );
        setSlides((current) => [...current, ...added].slice(0, 10));
    };

    const moveSlide = (index, direction) => {
        setSlides((current) => {
            const target = index + direction;
            if (target < 0 || target >= current.length) return current;
            const next = [...current];
            [next[index], next[target]] = [next[target], next[index]];
            return next;
        });
    };

    const goToStep2 = () => {
        if (slides.length < 2) {
            setMessage({ type: "error", text: "Select at least 2 products or photos to create a carousel." });
            return;
        }
        if (!caption.trim()) setCaption(buildDefaultCaption(slides));
        setPreviewIndex(0);
        setMessage({ type: "", text: "" });
        setStep(2);
    };

    const goToStep3 = async () => {
        setPreparing(true);
        setRenderProgress(0);
        setMusicalVideoUrl("");
        setMessage({ type: "", text: "" });
        try {
            const rendered = [];
            for (let index = 0; index < slides.length; index += 1) {
                const url = await renderCarouselSlideToDataUrl(slides[index], activeTemplate, {
                    showPrice,
                    badgeText: badgeText.trim(),
                    slideIndex: index,
                    totalSlides: slides.length,
                    fitMode,
                    zoom,
                    ratio: activeRatio,
                });
                rendered.push(url);
            }
            setPreparedSlides(rendered);

            // When music is selected, render a smooth Musical Carousel Video with mixed audio & upload!
            if (musicUrl) {
                try {
                    const blob = await renderMusicalCarouselVideoBlob(rendered, musicUrl, activeRatio, setRenderProgress);
                    const token = await getAuthToken();
                    const ext = blob.type.includes("mp4") ? "mp4" : "webm";
                    const videoFile = new File([blob], `orva-carousel-music.${ext}`, { type: blob.type || "video/webm" });
                    try {
                        const upData = await uploadVideoFileDirect(videoFile, { label: "musical-carousel", token });
                        setMusicalVideoUrl(upData.url);
                    } catch (upErr) {
                        setMusicalVideoUrl(URL.createObjectURL(blob));
                        setMessage({ type: "warning", text: upErr?.message || "Video preview ready — you can also publish as static photo slides." });
                    }
                } catch {
                    setMessage({ type: "warning", text: "Could not render audio video in this browser — your HD photo slides are ready to publish!" });
                }
            }

            setResults(null);
            setStep(3);
        } catch {
            setPreparedSlides(slides.map((s) => s.imageUrl));
            setStep(3);
        } finally {
            setPreparing(false);
        }
    };

    const publishMusicalCarousel = async (channels) => {
        if (!musicalVideoUrl || !musicalVideoUrl.startsWith("http")) {
            setMessage({ type: "error", text: "Musical video is still uploading or local only. Try publishing static slides instead." });
            return;
        }
        setPublishing(`music:${channels.join(",")}`);
        setMessage({ type: "", text: "" });
        const nextResults = {};
        try {
            const token = await getAuthToken();
            for (const ch of channels) {
                const endpoint = ch === "facebook"
                    ? "/api/facebook/reels/test-publish"
                    : "/api/instagram/reels/test-publish";
                try {
                    const res = await fetch(endpoint, {
                        method: "POST",
                        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                        body: JSON.stringify({
                            videoUrl: musicalVideoUrl,
                            caption: caption.trim(),
                            title: slides[0]?.title || "ORVA Carousel",
                            productId: slides[0]?.productId || null,
                        }),
                    });
                    const data = await res.json().catch(() => ({}));
                    nextResults[ch] = {
                        ok: res.ok && (data.ok !== false),
                        message: res.ok && (data.ok !== false)
                            ? `Published musical carousel with "${musicName || "music"}"!`
                            : (data.error || `Could not publish to ${ch}.`),
                    };
                } catch {
                    nextResults[ch] = { ok: false, message: `Network error publishing to ${ch}.` };
                }
            }
            setResults(nextResults);
            const allOk = channels.every((c) => nextResults[c]?.ok);
            setMessage({
                type: allOk ? "success" : "warning",
                text: allOk ? "Musical carousel published live!" : "Check channel status below.",
            });
        } finally {
            setPublishing("");
        }
    };

    const publishCarousel = async (channels) => {
        setPublishing(channels.join(","));
        setMessage({ type: "", text: "" });
        try {
            const token = await getAuthToken();
            const imagesToSend = preparedSlides.length >= 2 ? preparedSlides : slides.map((s) => s.imageUrl);
            const response = await fetch("/api/social/publish-carousel", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    images: imagesToSend,
                    caption: caption.trim(),
                    channels,
                    productIds: slides.map((s) => s.productId).filter(Boolean),
                }),
            });
            const data = await response.json().catch(() => ({}));
            setResults(data.results || null);
            if (!response.ok && !data.ok) {
                setMessage({ type: "error", text: data.error || data.message || "Could not publish carousel." });
                return;
            }
            setMessage({ type: "success", text: data.message || "Carousel published!" });
        } finally {
            setPublishing("");
        }
    };

    const copyCaption = async () => {
        if (!caption.trim()) return;
        await navigator.clipboard?.writeText(caption).catch(() => null);
        setMessage({ type: "success", text: "Caption copied to clipboard." });
    };

    const downloadCurrentSlide = () => {
        const src = preparedSlides[previewIndex] || slides[previewIndex]?.imageUrl;
        if (!src) return;
        const a = document.createElement("a");
        a.href = src;
        a.download = `orva-carousel-slide-${previewIndex + 1}.jpg`;
        a.click();
    };

    const currentSlide = slides[Math.min(previewIndex, Math.max(0, slides.length - 1))];
    const previewZoomScale = zoom / 100;

    return (
        <AuthGate allowedRoles="client">
            <DashboardShell
                role="client"
                eyebrow="Carousel Studio"
                title="Carousel Studio"
                description="Pick 2–10 products, choose a style & music, and publish straight to Instagram & Facebook."
            >
                <FeedbackMessage type={message.type} className="mb-3 sm:mb-5">{message.text}</FeedbackMessage>

                {/* Compact 3-Step Pill Bar */}
                <div className="mb-4 grid grid-cols-3 gap-1.5 rounded-2xl border border-[var(--border)] bg-[color:var(--liquid-glass)] p-1.5 shadow-sm backdrop-blur-xl sm:mb-6 sm:gap-3 sm:p-2">
                    {[
                        { num: 1, shortLabel: "Pick", label: "Pick Photos" },
                        { num: 2, shortLabel: "Style", label: "Style & Music" },
                        { num: 3, shortLabel: "Publish", label: "Publish" },
                    ].map((item) => {
                        const active = step === item.num;
                        const completed = step > item.num;
                        return (
                            <button
                                key={item.num}
                                type="button"
                                onClick={() => {
                                    if (item.num === 1) setStep(1);
                                    if (item.num === 2 && slides.length >= 2) goToStep2();
                                    if (item.num === 3 && slides.length >= 2) goToStep3();
                                }}
                                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-1.5 py-2 text-[11px] font-bold transition sm:gap-2 sm:px-2 sm:py-3 sm:text-sm ${
                                    active
                                        ? "bg-[linear-gradient(135deg,#1b4fd8,#3b72f6)] text-white shadow-md shadow-blue-600/25"
                                        : completed
                                            ? "bg-[var(--success-bg)] text-[var(--success)]"
                                            : "text-[var(--mid)] hover:bg-[var(--surface)]"
                                }`}
                            >
                                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-black sm:h-6 sm:w-6 sm:text-xs ${active ? "bg-white/20 text-white" : completed ? "bg-[var(--success)] text-white" : "bg-[var(--surface)] text-[var(--ink)]"}`}>
                                    {completed ? <Check className="h-3 w-3" /> : item.num}
                                </span>
                                <span className="whitespace-nowrap sm:hidden">{item.shortLabel}</span>
                                <span className="hidden truncate sm:inline">{item.label}</span>
                            </button>
                        );
                    })}
                </div>

                {/* STEP 1: Tap-and-Go Product Picker (Amazon / BigBasket Grid) */}
                {step === 1 ? (
                    <section className="dashboard-panel p-3.5 sm:p-6">
                        <div className="flex items-center justify-between gap-2">
                            <div>
                                <h2 className="text-base font-extrabold text-[var(--ink)] sm:text-xl">Tap 2–10 products</h2>
                                <p className="hidden text-sm text-[var(--mid)] sm:mt-0.5 sm:block">
                                    Tap any uploaded product below, or upload from your phone gallery.
                                </p>
                            </div>
                            <label className="btn-secondary btn-sm cursor-pointer rounded-full">
                                <Upload className="h-3.5 w-3.5" />
                                Upload
                                <input type="file" accept="image/*" multiple className="sr-only" onChange={handleUploadPhotos} />
                            </label>
                        </div>

                        {loading ? (
                            <div className="flex items-center gap-2 py-10 text-sm text-[var(--mid)]">
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Loading products...
                            </div>
                        ) : !products.length && !slides.length ? (
                            <EmptyState
                                icon={ImagePlus}
                                title="No product photos yet"
                                description="Tap Upload above to pick photos from your phone."
                                action={
                                    <div className="mt-4 flex justify-center">
                                        <Link href="/dashboard/upload-inventory/photos" className="btn-liquid">
                                            Upload Products
                                        </Link>
                                    </div>
                                }
                                className="mt-4"
                            />
                        ) : (
                            <div className="mt-3.5 grid grid-cols-3 gap-2 sm:mt-5 sm:grid-cols-3 sm:gap-3 md:grid-cols-4 lg:grid-cols-5">
                                {products.map((product) => {
                                    const selectedIndex = slides.findIndex((s) => s.productId === product.id);
                                    const isSelected = selectedIndex >= 0;
                                    const img = product.cleaned_image_url || product.image_url;
                                    return (
                                        <button
                                            key={product.id}
                                            type="button"
                                            onClick={() => toggleProduct(product)}
                                            className={`group relative cursor-pointer overflow-hidden rounded-2xl border-2 p-1.5 text-left transition-all duration-150 active:scale-95 sm:p-2 ${
                                                isSelected
                                                    ? "border-[var(--accent)] bg-[var(--accent-light)] shadow-md shadow-blue-600/15"
                                                    : "border-[var(--border)] bg-[var(--white)] hover:border-blue-300"
                                            }`}
                                        >
                                            <div className="relative aspect-square overflow-hidden rounded-xl bg-[var(--surface)] p-0.5 sm:p-1">
                                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                                <img src={img} alt={productName(product)} className="h-full w-full rounded-lg object-contain" />
                                                <span className={`absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-black shadow sm:h-7 sm:w-7 sm:text-xs ${isSelected ? "bg-[var(--accent)] text-white" : "bg-white/95 text-slate-700"}`}>
                                                    {isSelected ? selectedIndex + 1 : "+"}
                                                </span>
                                            </div>
                                            <p className="mt-1.5 truncate text-[11px] font-bold text-[var(--ink)] sm:text-xs">{productName(product)}</p>
                                            <p className="text-[11px] font-extrabold text-[var(--accent)] sm:text-xs">{formatINR(product.price || 0)}</p>
                                        </button>
                                    );
                                })}
                            </div>
                        )}

                        {slides.length > 0 ? (
                            <div className="sticky bottom-[5.25rem] z-20 mt-4 rounded-2xl border border-blue-200 bg-[color:var(--white)]/95 p-3 shadow-xl backdrop-blur-xl sm:static sm:mt-6 sm:border-[var(--border)] sm:bg-[var(--surface)] sm:p-4 sm:shadow-none">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 overflow-x-auto">
                                        {slides.map((slide, idx) => (
                                            <div key={slide.id} className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--white)] sm:h-14 sm:w-14">
                                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                                <img src={slide.imageUrl} alt={slide.title} className="h-full w-full object-contain" />
                                                <span className="absolute left-0.5 top-0.5 rounded bg-slate-950/80 px-1 text-[9px] font-bold text-white">{idx + 1}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => setSlides((c) => c.filter((s) => s.id !== slide.id))}
                                                    className="absolute bottom-0 right-0 rounded-tl bg-red-600/90 px-1 text-[9px] font-bold text-white"
                                                    aria-label="Remove slide"
                                                >
                                                    ×
                                                </button>
                                            </div>
                                        ))}
                                    </div>

                                    <button
                                        type="button"
                                        disabled={slides.length < 2}
                                        onClick={goToStep2}
                                        className="btn-liquid shrink-0 px-4 py-2.5 text-xs sm:px-5 sm:py-3 sm:text-sm"
                                    >
                                        {slides.length < 2 ? "Pick 1 more" : `Next (${slides.length})`}
                                        <ArrowRight className="h-4 w-4" />
                                    </button>
                                </div>

                                {/* Desktop Reorder Bar */}
                                <div className="mt-3 hidden items-center gap-2 overflow-x-auto sm:flex">
                                    {slides.map((slide, idx) => (
                                        <div key={`ord-${slide.id}`} className="flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--white)] px-2 py-1 text-[11px] font-bold text-[var(--mid)]">
                                            <span>#{idx + 1}</span>
                                            <button type="button" onClick={() => moveSlide(idx, -1)} disabled={idx === 0} className="disabled:opacity-30" aria-label="Move left">
                                                <ChevronLeft className="h-3.5 w-3.5" />
                                            </button>
                                            <button type="button" onClick={() => moveSlide(idx, 1)} disabled={idx === slides.length - 1} className="disabled:opacity-30" aria-label="Move right">
                                                <ChevronRight className="h-3.5 w-3.5" />
                                            </button>
                                            <button type="button" onClick={() => setSlides((c) => c.filter((s) => s.id !== slide.id))} className="text-[var(--danger)]" aria-label="Remove">
                                                <Trash2 className="h-3 w-3" />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ) : null}
                    </section>
                ) : null}

                {/* STEP 2: Preview FIRST on Mobile + 1-Tap Style & Music Dropdown */}
                {step === 2 ? (
                    <div className="grid gap-4 lg:grid-cols-[1fr_380px] lg:gap-6">
                        {/* Live Preview — ALWAYS VISIBLE FIRST ON MOBILE! */}
                        <aside className="dashboard-panel order-first h-fit p-3.5 sm:p-5 lg:order-last">
                            <div className="flex items-center justify-between">
                                <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-[var(--accent)]">Live Demo</p>
                                <div className="flex items-center gap-1.5">
                                    {musicUrl ? (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-light)] px-2 py-0.5 text-[10px] font-bold text-[var(--accent)]">
                                            <Music className="h-3 w-3" /> {musicName || "Music"}
                                        </span>
                                    ) : null}
                                    <span className="dashboard-badge badge-gray text-[10px]">{activeRatio.label}</span>
                                </div>
                            </div>

                            <div className="mx-auto mt-2.5 max-w-[245px] sm:max-w-[300px] lg:max-w-none">
                                <div
                                    className={`relative flex flex-col justify-between overflow-hidden rounded-2xl border border-[var(--border)] shadow-xl ${activeRatio.cssAspect}`}
                                    style={{
                                        background: `linear-gradient(145deg, ${activeTemplate.bgGradient[0]}, ${activeTemplate.bgGradient[1]})`,
                                    }}
                                >
                                    {currentSlide ? (
                                        <>
                                            {activeTemplate.layout === "blur-backdrop" ? (
                                                <>
                                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                                    <img
                                                        src={currentSlide.imageUrl}
                                                        alt=""
                                                        aria-hidden="true"
                                                        className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-55 blur-xl"
                                                    />
                                                    <div className="pointer-events-none absolute inset-0 bg-slate-950/35" />
                                                </>
                                            ) : null}

                                            <div className="relative z-10 flex items-center justify-between px-3 pt-2.5 sm:px-4 sm:pt-3.5">
                                                {badgeText.trim() ? (
                                                    <span
                                                        className="rounded-full px-2.5 py-0.5 text-[10px] font-extrabold shadow sm:px-3 sm:py-1 sm:text-[11px]"
                                                        style={{ background: activeTemplate.chipBg, color: activeTemplate.chipText }}
                                                    >
                                                        {badgeText.trim()}
                                                    </span>
                                                ) : <span />}
                                                <span className="rounded-full bg-slate-950/75 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur sm:px-2.5 sm:py-1 sm:text-[11px]">
                                                    {previewIndex + 1} / {slides.length}
                                                </span>
                                            </div>

                                            <div className="relative z-10 flex min-h-0 flex-1 items-center justify-center px-3 py-2 sm:px-4 sm:py-3">
                                                <div
                                                    className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-xl border shadow-md sm:rounded-2xl"
                                                    style={{
                                                        background: activeTemplate.layout === "blur-backdrop" ? "rgba(255,255,255,0.08)" : activeTemplate.frameBg,
                                                        borderColor: activeTemplate.frameBorder,
                                                        padding: fitMode === "fit" ? "6px" : "0px",
                                                    }}
                                                >
                                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                                    <img
                                                        src={currentSlide.imageUrl}
                                                        alt={currentSlide.title}
                                                        style={{ transform: `scale(${previewZoomScale})` }}
                                                        className={`h-full w-full transition-transform duration-150 ${
                                                            fitMode === "fill" ? "object-cover" : "object-contain"
                                                        }`}
                                                    />
                                                </div>
                                            </div>

                                            {activeTemplate.layout === "split-footer" ? (
                                                <div
                                                    className="relative z-10 flex items-end justify-between gap-2 px-3 py-2.5 sm:px-4 sm:py-3.5"
                                                    style={{ background: activeTemplate.footerBg }}
                                                >
                                                    <div className="min-w-0">
                                                        {showPrice ? (
                                                            <>
                                                                <p className="truncate text-xs font-extrabold sm:text-sm" style={{ color: activeTemplate.textColor }}>
                                                                    {currentSlide.title}
                                                                </p>
                                                                {Number(currentSlide.price || 0) > 0 ? (
                                                                    <p className="text-xs font-extrabold sm:text-sm" style={{ color: activeTemplate.accent }}>
                                                                        {formatINR(currentSlide.price)}
                                                                    </p>
                                                                ) : null}
                                                            </>
                                                        ) : null}
                                                    </div>
                                                    <span className="shrink-0 text-[10px] font-bold text-white/70">
                                                        {previewIndex < slides.length - 1 ? "Swipe →" : "DM"}
                                                    </span>
                                                </div>
                                            ) : showPrice ? (
                                                <div className="relative z-10 flex items-end justify-between gap-2 px-3 pb-3 pt-0.5 sm:px-4 sm:pb-4">
                                                    <div className="min-w-0">
                                                        <p className="truncate text-xs font-extrabold sm:text-sm" style={{ color: activeTemplate.textColor }}>
                                                            {currentSlide.title}
                                                        </p>
                                                        {Number(currentSlide.price || 0) > 0 ? (
                                                            <p className="text-xs font-extrabold sm:text-sm" style={{ color: activeTemplate.accent }}>
                                                                {formatINR(currentSlide.price)}
                                                            </p>
                                                        ) : null}
                                                    </div>
                                                    <span className="shrink-0 text-[10px] font-bold" style={{ color: activeTemplate.subTextColor }}>
                                                        {previewIndex < slides.length - 1 ? "Swipe →" : "DM"}
                                                    </span>
                                                </div>
                                            ) : <div className="h-2.5" />}
                                        </>
                                    ) : null}
                                </div>
                            </div>

                            <div className="mt-3 flex items-center justify-between">
                                <button
                                    type="button"
                                    disabled={previewIndex === 0}
                                    onClick={() => setPreviewIndex((i) => Math.max(0, i - 1))}
                                    className="btn-secondary btn-sm rounded-full px-3"
                                >
                                    <ChevronLeft className="h-4 w-4" />
                                </button>
                                <div className="flex gap-1.5">
                                    {slides.map((s, idx) => (
                                        <button
                                            key={s.id}
                                            type="button"
                                            onClick={() => setPreviewIndex(idx)}
                                            className={`h-2 rounded-full transition-all ${idx === previewIndex ? "w-5 bg-[var(--accent)]" : "w-2 bg-[var(--border)]"}`}
                                            aria-label={`Slide ${idx + 1}`}
                                        />
                                    ))}
                                </div>
                                <button
                                    type="button"
                                    disabled={previewIndex >= slides.length - 1}
                                    onClick={() => setPreviewIndex((i) => Math.min(slides.length - 1, i + 1))}
                                    className="btn-secondary btn-sm rounded-full px-3"
                                >
                                    <ChevronRight className="h-4 w-4" />
                                </button>
                            </div>

                            {slides.length > 1 && currentSlide ? (
                                <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--mid)]">
                                    <span>Slide {previewIndex + 1} of {slides.length}</span>
                                    <div className="flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            disabled={previewIndex === 0}
                                            onClick={() => {
                                                moveSlide(previewIndex, -1);
                                                setPreviewIndex((i) => Math.max(0, i - 1));
                                            }}
                                            className="rounded-lg border border-[var(--border)] bg-[var(--white)] px-2 py-1 text-[11px] font-bold text-[var(--ink)] disabled:opacity-35"
                                        >
                                            ← Move
                                        </button>
                                        <button
                                            type="button"
                                            disabled={previewIndex >= slides.length - 1}
                                            onClick={() => {
                                                moveSlide(previewIndex, 1);
                                                setPreviewIndex((i) => Math.min(slides.length - 1, i + 1));
                                            }}
                                            className="rounded-lg border border-[var(--border)] bg-[var(--white)] px-2 py-1 text-[11px] font-bold text-[var(--ink)] disabled:opacity-35"
                                        >
                                            Move →
                                        </button>
                                    </div>
                                </div>
                            ) : null}
                        </aside>

                        {/* Compact Click-and-Go Style + Music Controls */}
                        <section className="dashboard-panel space-y-4 p-4 sm:p-6">
                            {/* Horizontal swipeable style chips on mobile, clean grid on desktop */}
                            <div>
                                <label className="field-label">Style Template</label>
                                <div className="flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1.5 sm:grid sm:grid-cols-3 sm:gap-2.5 sm:overflow-visible">
                                    {carouselTemplates.map((tpl) => {
                                        const selected = tpl.id === templateId;
                                        return (
                                            <button
                                                key={tpl.id}
                                                type="button"
                                                onClick={() => setTemplateId(tpl.id)}
                                                className={`w-32 shrink-0 snap-start cursor-pointer rounded-2xl border-2 p-2.5 text-left transition active:scale-95 sm:w-auto sm:p-3 ${
                                                    selected
                                                        ? "border-[var(--accent)] bg-[var(--accent-light)] shadow-sm"
                                                        : "border-[var(--border)] bg-[var(--white)] hover:border-blue-300"
                                                }`}
                                            >
                                                <div className="flex items-center justify-between gap-1.5">
                                                    <span className="h-5 w-9 rounded-md border border-black/10" style={{ background: tpl.swatch }} />
                                                    <span className="truncate text-[10px] font-bold text-[var(--accent)]">{tpl.tag}</span>
                                                </div>
                                                <p className="mt-1.5 truncate text-xs font-extrabold text-[var(--ink)] sm:text-sm">{tpl.name}</p>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Compact 1-Row Music Dropdown for Carousel! */}
                            <MusicPicker
                                selectedUrl={musicUrl}
                                selectedName={musicName}
                                onChange={({ url, name }) => {
                                    setMusicUrl(url);
                                    setMusicName(name);
                                }}
                                onFeedback={setMessage}
                                label="Carousel Music (Optional)"
                                helper="Pick a track to publish your carousel as a musical slideshow video with audio, or leave silent for swipeable photo slides."
                            />

                            {/* Mobile Toggle for Extra Customization (always visible on desktop sm+) */}
                            <button
                                type="button"
                                onClick={() => setShowMoreOptions((v) => !v)}
                                className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs font-bold text-[var(--ink)] sm:hidden"
                            >
                                <span className="flex items-center gap-2">
                                    <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent)]" />
                                    Frame, Ratio, Tag &amp; Caption
                                </span>
                                <span className="text-[var(--accent)]">{showMoreOptions ? "Hide" : "Edit"}</span>
                            </button>

                            <div className={`${showMoreOptions ? "block" : "hidden"} space-y-4 sm:block`}>
                                <div className="grid gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:grid-cols-2">
                                    <div>
                                        <label className="field-label">Framing</label>
                                        <div className="grid grid-cols-2 gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => { setFitMode("fit"); setZoom(100); }}
                                                className={`flex cursor-pointer items-center justify-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-bold ${
                                                    fitMode === "fit"
                                                        ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                                                        : "border-[var(--border)] bg-[var(--white)] text-[var(--ink)]"
                                                }`}
                                            >
                                                <Minimize2 className="h-3.5 w-3.5" /> Fit Full
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => { setFitMode("fill"); setZoom(100); }}
                                                className={`flex cursor-pointer items-center justify-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-bold ${
                                                    fitMode === "fill"
                                                        ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                                                        : "border-[var(--border)] bg-[var(--white)] text-[var(--ink)]"
                                                }`}
                                            >
                                                <Maximize2 className="h-3.5 w-3.5" /> Fill
                                            </button>
                                        </div>
                                    </div>

                                    <div>
                                        <label className="field-label">Format</label>
                                        <div className="grid grid-cols-2 gap-1.5">
                                            {aspectRatios.map((ratio) => (
                                                <button
                                                    key={ratio.id}
                                                    type="button"
                                                    onClick={() => setRatioId(ratio.id)}
                                                    className={`cursor-pointer rounded-xl border px-2.5 py-2 text-xs font-bold ${
                                                        ratioId === ratio.id
                                                            ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                                                            : "border-[var(--border)] bg-[var(--white)] text-[var(--ink)]"
                                                    }`}
                                                >
                                                    {ratio.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="sm:col-span-2">
                                        <div className="flex items-center justify-between">
                                            <label className="field-label mb-0">Zoom</label>
                                            <span className="text-xs font-bold text-[var(--accent)]">{zoom}%</span>
                                        </div>
                                        <input
                                            type="range"
                                            min="80"
                                            max="130"
                                            step="2"
                                            value={zoom}
                                            onChange={(e) => setZoom(Number(e.target.value))}
                                            className="mt-1.5 w-full accent-blue-600"
                                        />
                                    </div>
                                </div>

                                <div className="grid gap-3 sm:grid-cols-2">
                                    <div>
                                        <label className="field-label">Top Tag</label>
                                        <input
                                            className="form-field py-2 text-sm"
                                            value={badgeText}
                                            onChange={(e) => setBadgeText(e.target.value)}
                                            placeholder="New Arrival"
                                        />
                                    </div>
                                    <div className="flex items-end">
                                        <label className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs font-bold text-[var(--ink)]">
                                            <input
                                                type="checkbox"
                                                className="h-4 w-4 accent-blue-700"
                                                checked={showPrice}
                                                onChange={(e) => setShowPrice(e.target.checked)}
                                            />
                                            Show name &amp; price
                                        </label>
                                    </div>
                                </div>

                                <div>
                                    <div className="mb-1 flex items-center justify-between">
                                        <label className="field-label mb-0">Caption</label>
                                        <button
                                            type="button"
                                            onClick={() => setCaption(buildDefaultCaption(slides))}
                                            className="inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-[var(--accent)]"
                                        >
                                            <Sparkles className="h-3.5 w-3.5" /> Auto-fill
                                        </button>
                                    </div>
                                    <textarea
                                        rows={3}
                                        className="form-field text-sm"
                                        value={caption}
                                        onChange={(e) => setCaption(e.target.value)}
                                        placeholder="Write caption..."
                                    />
                                </div>
                            </div>

                            {/* Sticky Bottom Action Bar on Mobile */}
                            <div className="sticky bottom-[4.75rem] z-20 flex items-center gap-2 rounded-2xl border border-blue-200 bg-[color:var(--white)]/95 p-2 shadow-xl backdrop-blur-xl sm:static sm:justify-between sm:border-0 sm:bg-transparent sm:p-0 sm:pt-2 sm:shadow-none">
                                <button type="button" onClick={() => setStep(1)} className="btn-secondary btn-sm w-auto shrink-0 whitespace-nowrap rounded-full px-3.5 text-xs sm:px-4 sm:text-sm">
                                    <ArrowLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                                    Back
                                </button>
                                <button type="button" disabled={preparing} onClick={goToStep3} className="btn-liquid min-w-0 flex-1 justify-center whitespace-nowrap px-4 py-2.5 text-xs sm:flex-none sm:px-5 sm:py-3 sm:text-sm">
                                    {preparing ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <Layers className="h-4 w-4 shrink-0" />}
                                    <span className="truncate">
                                        {preparing
                                            ? musicUrl
                                                ? `Mixing Music ${renderProgress}%`
                                                : "Preparing..."
                                            : musicUrl
                                                ? "Next: Publish ♪"
                                                : "Next: Publish"}
                                    </span>
                                    <ArrowRight className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                                </button>
                            </div>
                        </section>
                    </div>
                ) : null}

                {/* STEP 3: 1-Tap Publish (With Music or Static Slides) */}
                {step === 3 ? (
                    <div className="grid gap-4 lg:grid-cols-[360px_1fr] lg:gap-6">
                        <aside className="dashboard-panel h-fit p-3.5 sm:p-5">
                            <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-[var(--accent)]">
                                {musicalVideoUrl ? `Musical Carousel Ready ♪ (${musicName || "Music"})` : `Final Slides (${preparedSlides.length})`}
                            </p>

                            <div className="mx-auto mt-2.5 max-w-[260px] sm:max-w-[300px] lg:max-w-none">
                                {musicalVideoUrl ? (
                                    <div className={`relative overflow-hidden rounded-2xl border border-[var(--border)] bg-slate-950 shadow-lg ${activeRatio.cssAspect}`}>
                                        <video src={musicalVideoUrl} controls playsInline className="h-full w-full object-contain" />
                                    </div>
                                ) : (
                                    <>
                                        <div className={`relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-lg ${activeRatio.cssAspect}`}>
                                            {preparedSlides[previewIndex] ? (
                                                // eslint-disable-next-line @next/next/no-img-element
                                                <img src={preparedSlides[previewIndex]} alt={`Final slide ${previewIndex + 1}`} className="h-full w-full object-contain" />
                                            ) : null}
                                        </div>
                                        <div className="mt-2.5 flex items-center justify-between gap-2">
                                            <button type="button" disabled={previewIndex === 0} onClick={() => setPreviewIndex((i) => Math.max(0, i - 1))} className="btn-secondary btn-sm rounded-full px-3">
                                                <ChevronLeft className="h-4 w-4" />
                                            </button>
                                            <span className="text-xs font-bold text-[var(--mid)]">{previewIndex + 1} / {preparedSlides.length}</span>
                                            <button type="button" disabled={previewIndex >= preparedSlides.length - 1} onClick={() => setPreviewIndex((i) => Math.min(preparedSlides.length - 1, i + 1))} className="btn-secondary btn-sm rounded-full px-3">
                                                <ChevronRight className="h-4 w-4" />
                                            </button>
                                        </div>
                                    </>
                                )}
                            </div>

                            {musicalVideoUrl ? (
                                <a href={musicalVideoUrl} download="orva-musical-carousel.mp4" className="btn-ghost btn-sm mt-2.5 w-full rounded-full">
                                    <Download className="h-3.5 w-3.5" /> Download Musical Video
                                </a>
                            ) : (
                                <button type="button" onClick={downloadCurrentSlide} className="btn-ghost btn-sm mt-2.5 w-full rounded-full">
                                    <Download className="h-3.5 w-3.5" /> Download Slide
                                </button>
                            )}
                        </aside>

                        <section className="dashboard-panel p-4 sm:p-6">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h2 className="text-lg font-extrabold text-[var(--ink)] sm:text-xl">Publish Now</h2>
                                <div className="flex gap-1.5">
                                    <span className={`dashboard-badge ${igConnected ? "badge-green" : "badge-warn"}`}>
                                        IG {igConnected ? "✓" : "!"}
                                    </span>
                                    <span className={`dashboard-badge ${fbConnected ? "badge-green" : "badge-warn"}`}>
                                        FB {fbConnected ? "✓" : "!"}
                                    </span>
                                </div>
                            </div>

                            {!igConnected || !fbConnected ? (
                                <Link href="/dashboard/connections" className="mt-2 inline-block text-xs font-bold text-[var(--accent)] underline">
                                    Connect Instagram or Facebook →
                                </Link>
                            ) : null}

                            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                                {musicalVideoUrl ? (
                                    <>
                                        <button
                                            type="button"
                                            disabled={Boolean(publishing)}
                                            onClick={() => publishMusicalCarousel(["instagram", "facebook"])}
                                            className="btn-liquid w-full sm:col-span-2"
                                        >
                                            {publishing === "music:instagram,facebook" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Music className="h-4 w-4" />}
                                            Publish Carousel with Music (IG &amp; FB)
                                        </button>
                                        <button
                                            type="button"
                                            disabled={Boolean(publishing)}
                                            onClick={() => publishMusicalCarousel(["instagram"])}
                                            className="btn-secondary w-full rounded-full text-xs sm:text-sm"
                                        >
                                            Instagram with Music
                                        </button>
                                        <button
                                            type="button"
                                            disabled={Boolean(publishing)}
                                            onClick={() => publishMusicalCarousel(["facebook"])}
                                            className="btn-secondary w-full rounded-full text-xs sm:text-sm"
                                        >
                                            Facebook with Music
                                        </button>
                                        <button
                                            type="button"
                                            disabled={Boolean(publishing)}
                                            onClick={() => publishCarousel(["instagram", "facebook"])}
                                            className="btn-ghost w-full rounded-full text-xs sm:col-span-2"
                                        >
                                            Or publish as swipeable photo slides (without music)
                                        </button>
                                    </>
                                ) : (
                                    <>
                                        <button
                                            type="button"
                                            disabled={Boolean(publishing)}
                                            onClick={() => publishCarousel(["instagram", "facebook"])}
                                            className="btn-liquid w-full sm:col-span-2"
                                        >
                                            {publishing === "instagram,facebook" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                                            Publish Carousel (IG &amp; FB)
                                        </button>
                                        <button
                                            type="button"
                                            disabled={Boolean(publishing)}
                                            onClick={() => publishCarousel(["instagram"])}
                                            className="btn-secondary w-full rounded-full text-xs sm:text-sm"
                                        >
                                            Instagram Only
                                        </button>
                                        <button
                                            type="button"
                                            disabled={Boolean(publishing)}
                                            onClick={() => publishCarousel(["facebook"])}
                                            className="btn-secondary w-full rounded-full text-xs sm:text-sm"
                                        >
                                            Facebook Only
                                        </button>
                                    </>
                                )}
                            </div>

                            <div className="mt-3.5">
                                <ScheduleOnCalendarBox
                                    format={musicalVideoUrl ? "reel" : "carousel"}
                                    title={slides[0]?.title ? `${slides[0].title} (${slides.length} slides)` : `Carousel (${slides.length} slides)`}
                                    caption={caption.trim()}
                                    mediaUrl={musicalVideoUrl || preparedSlides[0] || slides[0]?.imageUrl || ""}
                                    mediaKind={musicalVideoUrl ? "video" : "image"}
                                    slideUrls={musicalVideoUrl ? [] : (preparedSlides.length >= 2 ? preparedSlides : slides.map((s) => s.imageUrl))}
                                    productId={slides[0]?.productId || null}
                                    productIds={slides.map((s) => s.productId).filter(Boolean)}
                                    igConnected={igConnected}
                                    fbConnected={fbConnected}
                                    onFeedback={setMessage}
                                />
                            </div>

                            {results ? (
                                <div className="mt-4 grid gap-2">
                                    {Object.entries(results).map(([channel, res]) => (
                                        <div
                                            key={channel}
                                            className={`flex items-start gap-2 rounded-2xl border p-3 text-xs sm:text-sm ${
                                                res.ok
                                                    ? "border-emerald-300 bg-[var(--success-bg)] text-[var(--success)]"
                                                    : "border-red-300 bg-[var(--danger-bg)] text-[var(--danger)]"
                                            }`}
                                        >
                                            {res.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : null}
                                            <p><strong className="capitalize">{channel}:</strong> {res.message}</p>
                                        </div>
                                    ))}
                                </div>
                            ) : null}

                            <div className="mt-5 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3.5">
                                <button type="button" onClick={() => setStep(2)} className="btn-ghost btn-sm rounded-full">
                                    <ArrowLeft className="h-4 w-4" /> Edit Style / Music
                                </button>
                                <button type="button" onClick={copyCaption} className="btn-secondary btn-sm rounded-full">
                                    <Copy className="h-3.5 w-3.5" /> Copy Caption
                                </button>
                            </div>
                        </section>
                    </div>
                ) : null}
            </DashboardShell>
        </AuthGate>
    );
}
