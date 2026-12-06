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
    Send,
    Sparkles,
    Trash2,
    Upload,
} from "lucide-react";
import { productName } from "../../app/lib/inventory";
import { formatINR } from "../../app/lib/pricing";
import { getAuthToken } from "../../app/lib/supabase";
import { AuthGate } from "../AuthGate";
import { DashboardShell } from "../DashboardShell";
import { EmptyState, FeedbackMessage } from "../DashboardUI";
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

export function CarouselStudioPage() {
    const [step, setStep] = useState(1);
    const [products, setProducts] = useState([]);
    const [connections, setConnections] = useState([]);
    const [loading, setLoading] = useState(true);
    const [slides, setSlides] = useState([]);

    // Step 2 brand template & framing controls
    const [templateId, setTemplateId] = useState("studio-gallery");
    const [ratioId, setRatioId] = useState("portrait");
    const [fitMode, setFitMode] = useState("fit"); // "fit" (uncropped default!) | "fill"
    const [zoom, setZoom] = useState(100);
    const [showPrice, setShowPrice] = useState(true);
    const [badgeText, setBadgeText] = useState("New Arrival");
    const [caption, setCaption] = useState("");
    const [previewIndex, setPreviewIndex] = useState(0);

    // Step 3 export & publish
    const [preparedSlides, setPreparedSlides] = useState([]);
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
            setResults(null);
            setStep(3);
        } catch {
            setPreparedSlides(slides.map((s) => s.imageUrl));
            setStep(3);
        } finally {
            setPreparing(false);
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
                title="Create Brand-Ready Carousels"
                description="Pick 2 to 10 products, choose a studio template that keeps your full product uncropped, and export straight to Instagram & Facebook."
            >
                <FeedbackMessage type={message.type} className="mb-5">{message.text}</FeedbackMessage>

                {/* 3-Step Visual Stepper */}
                <div className="mb-6 grid grid-cols-3 gap-2 rounded-2xl border border-[var(--border)] bg-[color:var(--liquid-glass)] p-2 shadow-sm backdrop-blur-xl sm:gap-3">
                    {[
                        { num: 1, label: "Choose Photos" },
                        { num: 2, label: "Template & Frame" },
                        { num: 3, label: "Publish IG & FB" },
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

                {/* STEP 1: Select Products or Upload Photos */}
                {step === 1 ? (
                    <section className="dashboard-panel p-5 sm:p-6">
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                                <h2 className="text-xl font-bold text-[var(--ink)]">Step 1: Tap 2 to 10 products or photos</h2>
                                <p className="mt-1 text-sm text-[var(--mid)]">
                                    Tap any uploaded product below, or add photos directly from your phone gallery.
                                </p>
                            </div>
                            <label className="btn-secondary cursor-pointer rounded-full">
                                <Upload className="h-4 w-4" />
                                Upload Photos
                                <input type="file" accept="image/*" multiple className="sr-only" onChange={handleUploadPhotos} />
                            </label>
                        </div>

                        {loading ? (
                            <div className="flex items-center gap-2 py-12 text-sm text-[var(--mid)]">
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Loading your uploaded products...
                            </div>
                        ) : !products.length && !slides.length ? (
                            <EmptyState
                                icon={ImagePlus}
                                title="No product photos yet"
                                description="Upload product photos first, or tap Upload Photos above to pick images right from your phone."
                                action={
                                    <div className="mt-5 flex flex-wrap justify-center gap-3">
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
                                    const selectedIndex = slides.findIndex((s) => s.productId === product.id);
                                    const isSelected = selectedIndex >= 0;
                                    const img = product.cleaned_image_url || product.image_url;
                                    return (
                                        <button
                                            key={product.id}
                                            type="button"
                                            onClick={() => toggleProduct(product)}
                                            className={`group relative cursor-pointer overflow-hidden rounded-2xl border-2 p-2 text-left transition-all duration-200 ${
                                                isSelected
                                                    ? "border-[var(--accent)] bg-[var(--accent-light)] shadow-lg shadow-blue-600/15"
                                                    : "border-[var(--border)] bg-[var(--white)] hover:border-blue-300"
                                            }`}
                                        >
                                            <div className="relative aspect-square overflow-hidden rounded-xl bg-[var(--surface)] p-1">
                                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                                <img src={img} alt={productName(product)} className="h-full w-full rounded-lg object-contain transition duration-300 group-hover:scale-105" />
                                                <span className={`absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full text-xs font-black shadow ${isSelected ? "bg-[var(--accent)] text-white" : "bg-white/90 text-slate-700"}`}>
                                                    {isSelected ? selectedIndex + 1 : "+"}
                                                </span>
                                            </div>
                                            <p className="mt-2 truncate text-xs font-bold text-[var(--ink)]">{productName(product)}</p>
                                            <p className="text-xs font-semibold text-[var(--accent)]">{formatINR(product.price || 0)}</p>
                                        </button>
                                    );
                                })}
                            </div>
                        )}

                        {slides.length > 0 ? (
                            <div className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <p className="text-sm font-bold text-[var(--ink)]">
                                        Selected Slides ({slides.length}/10)
                                    </p>
                                    <span className="text-xs text-[var(--mid)]">
                                        {slides.length < 2 ? "Pick at least 1 more image" : "Ready for Step 2"}
                                    </span>
                                </div>
                                <div className="mt-3 flex gap-3 overflow-x-auto pb-2">
                                    {slides.map((slide, idx) => (
                                        <div key={slide.id} className="w-28 shrink-0 rounded-xl border border-[var(--border)] bg-[var(--white)] p-1.5">
                                            <div className="relative aspect-square overflow-hidden rounded-lg bg-[var(--surface)]">
                                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                                <img src={slide.imageUrl} alt={slide.title} className="h-full w-full object-contain" />
                                                <span className="absolute left-1.5 top-1.5 rounded-full bg-slate-950/80 px-2 py-0.5 text-[10px] font-bold text-white">
                                                    {idx + 1}
                                                </span>
                                            </div>
                                            <div className="mt-1.5 flex items-center justify-between gap-1">
                                                <button type="button" onClick={() => moveSlide(idx, -1)} disabled={idx === 0} className="rounded p-1 text-[var(--mid)] hover:bg-[var(--surface)] disabled:opacity-30" aria-label="Move left">
                                                    <ChevronLeft className="h-3.5 w-3.5" />
                                                </button>
                                                <button type="button" onClick={() => moveSlide(idx, 1)} disabled={idx === slides.length - 1} className="rounded p-1 text-[var(--mid)] hover:bg-[var(--surface)] disabled:opacity-30" aria-label="Move right">
                                                    <ChevronRight className="h-3.5 w-3.5" />
                                                </button>
                                                <button type="button" onClick={() => setSlides((c) => c.filter((s) => s.id !== slide.id))} className="rounded p-1 text-[var(--danger)] hover:bg-[var(--danger-bg)]" aria-label="Remove slide">
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                <div className="mt-4 flex justify-end">
                                    <button type="button" disabled={slides.length < 2} onClick={goToStep2} className="btn-liquid w-full sm:w-auto">
                                        Next: Choose Brand Template
                                        <ArrowRight className="h-4 w-4" />
                                    </button>
                                </div>
                            </div>
                        ) : null}
                    </section>
                ) : null}

                {/* STEP 2: Brand Style Templates, Uncropped Framing & Live Preview */}
                {step === 2 ? (
                    <div className="grid gap-6 lg:grid-cols-[1fr_390px]">
                        <section className="dashboard-panel p-5 sm:p-6">
                            <h2 className="text-xl font-bold text-[var(--ink)]">Step 2: Pick a Brand Style Template</h2>
                            <p className="mt-1 text-sm text-[var(--mid)]">
                                By default, ORVA frames your <strong>entire product without zooming or cutting edges</strong>. Pick any brand look below.
                            </p>

                            {/* 6 Brand Style Templates */}
                            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                {carouselTemplates.map((tpl) => {
                                    const selected = tpl.id === templateId;
                                    return (
                                        <button
                                            key={tpl.id}
                                            type="button"
                                            onClick={() => setTemplateId(tpl.id)}
                                            className={`cursor-pointer rounded-2xl border-2 p-3.5 text-left transition-all duration-200 ${
                                                selected
                                                    ? "border-[var(--accent)] bg-[var(--accent-light)] shadow-md shadow-blue-600/10"
                                                    : "border-[var(--border)] bg-[var(--white)] hover:border-blue-300"
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="h-7 w-12 rounded-lg border border-black/10 shadow-inner" style={{ background: tpl.swatch }} />
                                                <span className="dashboard-badge badge-blue text-[10px]">{tpl.tag}</span>
                                            </div>
                                            <p className="mt-2.5 text-sm font-bold text-[var(--ink)]">{tpl.name}</p>
                                            <p className="mt-0.5 text-xs leading-5 text-[var(--mid)]">{tpl.desc}</p>
                                        </button>
                                    );
                                })}
                            </div>

                            {/* Framing, Aspect Ratio & Zoom Controls */}
                            <div className="mt-5 grid gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:grid-cols-2">
                                <div>
                                    <label className="field-label">Image Framing</label>
                                    <div className="grid grid-cols-2 gap-2">
                                        <button
                                            type="button"
                                            onClick={() => { setFitMode("fit"); setZoom(100); }}
                                            className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                                                fitMode === "fit"
                                                    ? "border-[var(--accent)] bg-[var(--accent)] text-white shadow-sm"
                                                    : "border-[var(--border)] bg-[var(--white)] text-[var(--ink)]"
                                            }`}
                                        >
                                            <Minimize2 className="h-3.5 w-3.5" />
                                            Fit Full (No Crop)
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => { setFitMode("fill"); setZoom(100); }}
                                            className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                                                fitMode === "fill"
                                                    ? "border-[var(--accent)] bg-[var(--accent)] text-white shadow-sm"
                                                    : "border-[var(--border)] bg-[var(--white)] text-[var(--ink)]"
                                            }`}
                                        >
                                            <Maximize2 className="h-3.5 w-3.5" />
                                            Fill Frame
                                        </button>
                                    </div>
                                </div>

                                <div>
                                    <label className="field-label">Carousel Format</label>
                                    <div className="grid grid-cols-2 gap-2">
                                        {aspectRatios.map((ratio) => (
                                            <button
                                                key={ratio.id}
                                                type="button"
                                                onClick={() => setRatioId(ratio.id)}
                                                className={`cursor-pointer rounded-xl border px-3 py-2 text-left transition ${
                                                    ratioId === ratio.id
                                                        ? "border-[var(--accent)] bg-[var(--accent)] text-white shadow-sm"
                                                        : "border-[var(--border)] bg-[var(--white)] text-[var(--ink)]"
                                                }`}
                                            >
                                                <span className="block text-xs font-bold">{ratio.label}</span>
                                                <span className={`block text-[10px] ${ratioId === ratio.id ? "text-white/80" : "text-[var(--mid)]"}`}>{ratio.hint}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="sm:col-span-2">
                                    <div className="flex items-center justify-between">
                                        <label className="field-label mb-0">Fine Zoom Adjustment</label>
                                        <span className="text-xs font-bold text-[var(--accent)]">{zoom}%</span>
                                    </div>
                                    <input
                                        type="range"
                                        min="80"
                                        max="130"
                                        step="2"
                                        value={zoom}
                                        onChange={(e) => setZoom(Number(e.target.value))}
                                        className="mt-2 w-full accent-blue-600"
                                    />
                                </div>
                            </div>

                            <div className="mt-5 grid gap-4 sm:grid-cols-2">
                                <div>
                                    <label className="field-label">Top Brand / Offer Tag (Optional)</label>
                                    <input
                                        className="form-field"
                                        value={badgeText}
                                        onChange={(e) => setBadgeText(e.target.value)}
                                        placeholder="e.g. New Arrival, Festive Edit"
                                    />
                                </div>
                                <div className="flex items-end">
                                    <label className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm font-semibold text-[var(--ink)]">
                                        <input
                                            type="checkbox"
                                            className="h-4 w-4 accent-blue-700"
                                            checked={showPrice}
                                            onChange={(e) => setShowPrice(e.target.checked)}
                                        />
                                        Show product name &amp; price
                                    </label>
                                </div>
                            </div>

                            <div className="mt-5">
                                <div className="mb-1.5 flex items-center justify-between">
                                    <label className="field-label mb-0">Instagram &amp; Facebook Caption</label>
                                    <button
                                        type="button"
                                        onClick={() => setCaption(buildDefaultCaption(slides))}
                                        className="inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-[var(--accent)] hover:underline"
                                    >
                                        <Sparkles className="h-3.5 w-3.5" />
                                        Auto-fill from products
                                    </button>
                                </div>
                                <textarea
                                    rows={4}
                                    className="form-field"
                                    value={caption}
                                    onChange={(e) => setCaption(e.target.value)}
                                    placeholder="Write your carousel caption..."
                                />
                            </div>

                            <div className="mt-6 flex flex-wrap justify-between gap-3">
                                <button type="button" onClick={() => setStep(1)} className="btn-secondary rounded-full">
                                    <ArrowLeft className="h-4 w-4" />
                                    Back
                                </button>
                                <button type="button" disabled={preparing} onClick={goToStep3} className="btn-liquid">
                                    {preparing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Layers className="h-4 w-4" />}
                                    {preparing ? "Rendering HD slides..." : "Next: Preview Final Export"}
                                    <ArrowRight className="h-4 w-4" />
                                </button>
                            </div>
                        </section>

                        {/* Live Brand Template Preview */}
                        <aside className="dashboard-panel h-fit p-5">
                            <div className="flex items-center justify-between">
                                <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--accent)]">Live Brand Preview</p>
                                <span className="dashboard-badge badge-gray">{activeRatio.label}</span>
                            </div>

                            <div
                                className={`relative mt-3 flex flex-col justify-between overflow-hidden rounded-2xl border border-[var(--border)] shadow-2xl ${activeRatio.cssAspect}`}
                                style={{
                                    background: `linear-gradient(145deg, ${activeTemplate.bgGradient[0]}, ${activeTemplate.bgGradient[1]})`,
                                }}
                            >
                                {currentSlide ? (
                                    <>
                                        {/* Blurred backdrop layer for Ambient Blur template */}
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

                                        {/* Top Row: Offer Chip + Slide Counter */}
                                        <div className="relative z-10 flex items-center justify-between px-4 pt-3.5">
                                            {badgeText.trim() ? (
                                                <span
                                                    className="rounded-full px-3 py-1 text-[11px] font-extrabold shadow"
                                                    style={{ background: activeTemplate.chipBg, color: activeTemplate.chipText }}
                                                >
                                                    {badgeText.trim()}
                                                </span>
                                            ) : <span />}
                                            <span className="rounded-full bg-slate-950/75 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur">
                                                {previewIndex + 1} / {slides.length}
                                            </span>
                                        </div>

                                        {/* Center Framed Product Image (Uncropped by default!) */}
                                        <div className="relative z-10 flex min-h-0 flex-1 items-center justify-center px-4 py-3">
                                            <div
                                                className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-2xl border shadow-lg"
                                                style={{
                                                    background: activeTemplate.layout === "blur-backdrop" ? "rgba(255,255,255,0.08)" : activeTemplate.frameBg,
                                                    borderColor: activeTemplate.frameBorder,
                                                    padding: fitMode === "fit" ? "8px" : "0px",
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

                                        {/* Bottom Info Bar */}
                                        {activeTemplate.layout === "split-footer" ? (
                                            <div
                                                className="relative z-10 flex items-end justify-between gap-2 px-4 py-3.5"
                                                style={{ background: activeTemplate.footerBg }}
                                            >
                                                <div className="min-w-0">
                                                    {showPrice ? (
                                                        <>
                                                            <p className="truncate text-sm font-extrabold" style={{ color: activeTemplate.textColor }}>
                                                                {currentSlide.title}
                                                            </p>
                                                            {Number(currentSlide.price || 0) > 0 ? (
                                                                <p className="text-sm font-extrabold" style={{ color: activeTemplate.accent }}>
                                                                    {formatINR(currentSlide.price)}
                                                                </p>
                                                            ) : null}
                                                        </>
                                                    ) : null}
                                                </div>
                                                <span className="shrink-0 text-[11px] font-bold text-white/70">
                                                    {previewIndex < slides.length - 1 ? "Swipe →" : "DM to Order"}
                                                </span>
                                            </div>
                                        ) : showPrice ? (
                                            <div className="relative z-10 flex items-end justify-between gap-2 px-4 pb-4 pt-0.5">
                                                <div className="min-w-0">
                                                    <p className="truncate text-sm font-extrabold" style={{ color: activeTemplate.textColor }}>
                                                        {currentSlide.title}
                                                    </p>
                                                    {Number(currentSlide.price || 0) > 0 ? (
                                                        <p className="text-sm font-extrabold" style={{ color: activeTemplate.accent }}>
                                                            {formatINR(currentSlide.price)}
                                                        </p>
                                                    ) : null}
                                                </div>
                                                <span className="shrink-0 text-[11px] font-bold" style={{ color: activeTemplate.subTextColor }}>
                                                    {previewIndex < slides.length - 1 ? "Swipe →" : "DM to Order"}
                                                </span>
                                            </div>
                                        ) : <div className="h-3" />}
                                    </>
                                ) : null}
                            </div>

                            <div className="mt-4 flex items-center justify-between">
                                <button
                                    type="button"
                                    disabled={previewIndex === 0}
                                    onClick={() => setPreviewIndex((i) => Math.max(0, i - 1))}
                                    className="btn-secondary btn-sm rounded-full"
                                >
                                    <ChevronLeft className="h-4 w-4" /> Prev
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
                                    className="btn-secondary btn-sm rounded-full"
                                >
                                    Next <ChevronRight className="h-4 w-4" />
                                </button>
                            </div>
                        </aside>
                    </div>
                ) : null}

                {/* STEP 3: Publish to Instagram & Facebook */}
                {step === 3 ? (
                    <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
                        <aside className="dashboard-panel h-fit p-5">
                            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--accent)]">
                                Final Exported Slides ({preparedSlides.length}) · {activeRatio.label}
                            </p>
                            <div className={`relative mt-3 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-lg ${activeRatio.cssAspect}`}>
                                {preparedSlides[previewIndex] ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={preparedSlides[previewIndex]} alt={`Final slide ${previewIndex + 1}`} className="h-full w-full object-contain" />
                                ) : null}
                            </div>
                            <div className="mt-3 flex items-center justify-between gap-2">
                                <button type="button" disabled={previewIndex === 0} onClick={() => setPreviewIndex((i) => Math.max(0, i - 1))} className="btn-secondary btn-sm rounded-full">
                                    <ChevronLeft className="h-4 w-4" />
                                </button>
                                <span className="text-xs font-bold text-[var(--mid)]">Slide {previewIndex + 1} of {preparedSlides.length}</span>
                                <button type="button" disabled={previewIndex >= preparedSlides.length - 1} onClick={() => setPreviewIndex((i) => Math.min(preparedSlides.length - 1, i + 1))} className="btn-secondary btn-sm rounded-full">
                                    <ChevronRight className="h-4 w-4" />
                                </button>
                            </div>
                            <button type="button" onClick={downloadCurrentSlide} className="btn-ghost btn-sm mt-3 w-full rounded-full">
                                <Download className="h-3.5 w-3.5" />
                                Download This Slide
                            </button>
                        </aside>

                        <section className="dashboard-panel p-5 sm:p-6">
                            <h2 className="text-xl font-bold text-[var(--ink)]">Step 3: Export &amp; Publish Carousel</h2>
                            <p className="mt-1 text-sm text-[var(--mid)]">
                                Every slide is rendered in crisp HD ({activeRatio.width}×{activeRatio.height}) with your chosen <strong>{activeTemplate.name}</strong> brand template.
                            </p>

                            <div className="mt-5 grid gap-3 sm:grid-cols-2">
                                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                                    <div className="flex items-center justify-between">
                                        <span className="font-bold text-[var(--ink)]">Instagram Business</span>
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
                                        <span className="font-bold text-[var(--ink)]">Facebook Page</span>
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
                                    onClick={() => publishCarousel(["instagram", "facebook"])}
                                    className="btn-liquid w-full sm:col-span-2"
                                >
                                    {publishing === "instagram,facebook" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                                    Publish Carousel to Instagram &amp; Facebook
                                </button>
                                <button
                                    type="button"
                                    disabled={Boolean(publishing)}
                                    onClick={() => publishCarousel(["instagram"])}
                                    className="btn-secondary w-full rounded-full"
                                >
                                    {publishing === "instagram" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                                    Instagram Carousel Only
                                </button>
                                <button
                                    type="button"
                                    disabled={Boolean(publishing)}
                                    onClick={() => publishCarousel(["facebook"])}
                                    className="btn-secondary w-full rounded-full"
                                >
                                    {publishing === "facebook" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                                    Facebook Carousel Only
                                </button>
                            </div>

                            <div className="mt-4">
                                <ScheduleOnCalendarBox
                                    format="carousel"
                                    title={slides[0]?.title ? `${slides[0].title} (${slides.length} slides)` : `Carousel (${slides.length} slides)`}
                                    caption={caption.trim()}
                                    mediaUrl={preparedSlides[0] || slides[0]?.imageUrl || ""}
                                    slideUrls={preparedSlides.length >= 2 ? preparedSlides : slides.map((s) => s.imageUrl)}
                                    productId={slides[0]?.productId || null}
                                    productIds={slides.map((s) => s.productId).filter(Boolean)}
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

                            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
                                <button type="button" onClick={() => setStep(2)} className="btn-ghost rounded-full">
                                    <ArrowLeft className="h-4 w-4" />
                                    Change Template / Framing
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
