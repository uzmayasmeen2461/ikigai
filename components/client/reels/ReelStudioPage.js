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
    Shuffle,
    SlidersHorizontal,
    Sparkles,
    Upload,
    Volume2,
} from "lucide-react";
import { productName } from "../../../app/lib/inventory";
import { formatINR } from "../../../app/lib/pricing";
import { reelMusicLibrary, reelTemplates } from "../../../app/lib/reels";
import { getAuthToken } from "../../../app/lib/supabase";
import { uploadVideoFileDirect } from "../../../app/lib/uploadMediaClient";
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
    if (templateId === "sketch-fill-reveal") {
        return {
            bg: "#D8C8CA",
            bgEnd: "#B49B9E",
            previewGradient: "linear-gradient(155deg, #E2D5D7 0%, #C8B5B8 52%, #AE969A 100%)",
            ink: "#261421",
            mutedInk: "rgba(38, 20, 33, 0.72)",
            accent: "#6A1E55",
            badgeBg: "#261421",
            badgeText: "#FAF4F5",
            isLight: true,
        };
    }
    if (templateId === "luxury-studio-float") {
        return {
            bg: "#FAF5ED",
            bgEnd: "#E6DAC6",
            previewGradient: "radial-gradient(circle at 50% 28%, #FFFDF9 0%, #F4ECDF 54%, #E3D5BF 100%)",
            ink: "#1E1914",
            mutedInk: "rgba(30, 25, 20, 0.70)",
            accent: "#9F7222",
            badgeBg: "#1E1914",
            badgeText: "#F9E7C2",
            isLight: true,
        };
    }
    if (templateId === "glass-wipe-reveal") {
        return {
            bg: "#070E1F",
            bgEnd: "#13264D",
            previewGradient: "linear-gradient(155deg, #070E1F 0%, #102042 54%, #081226 100%)",
            ink: "#FFFFFF",
            mutedInk: "rgba(255, 255, 255, 0.78)",
            accent: "#7DD3FC",
            badgeBg: "rgba(125, 211, 252, 0.2)",
            badgeText: "#E0F2FE",
            isLight: false,
        };
    }
    if (templateId === "beat-drop-flash") {
        return {
            bg: "#0B091A",
            bgEnd: "#261243",
            previewGradient: "radial-gradient(circle at 50% 34%, #311757 0%, #160D2B 58%, #090714 100%)",
            ink: "#FFFFFF",
            mutedInk: "rgba(255, 255, 255, 0.80)",
            accent: "#FB7185",
            badgeBg: "#F43F5E",
            badgeText: "#FFFFFF",
            isLight: false,
        };
    }
    if (templateId === "luxury-showcase") {
        return {
            bg: "#050B17",
            bgEnd: "#121C30",
            previewGradient: "linear-gradient(160deg, #050B17 0%, #121C30 100%)",
            ink: "#FFFFFF",
            mutedInk: "rgba(255, 255, 255, 0.82)",
            accent: "#E5C17B",
            badgeBg: "#E5C17B",
            badgeText: "#050B17",
            isLight: false,
        };
    }
    if (templateId === "festival-offer") {
        return {
            bg: "#260E1A",
            bgEnd: "#4A182D",
            previewGradient: "linear-gradient(160deg, #260E1A 0%, #4A182D 100%)",
            ink: "#FFFFFF",
            mutedInk: "rgba(255, 255, 255, 0.84)",
            accent: "#FBBF24",
            badgeBg: "#FBBF24",
            badgeText: "#260E1A",
            isLight: false,
        };
    }
    if (templateId === "new-arrival") {
        return {
            bg: "#071827",
            bgEnd: "#102F47",
            previewGradient: "linear-gradient(160deg, #071827 0%, #102F47 100%)",
            ink: "#FFFFFF",
            mutedInk: "rgba(255, 255, 255, 0.84)",
            accent: "#5EEAD4",
            badgeBg: "#FFFFFF",
            badgeText: "#0F1923",
            isLight: false,
        };
    }
    return {
        bg: "#081A36",
        bgEnd: "#143466",
        previewGradient: "linear-gradient(160deg, #081A36 0%, #143466 100%)",
        ink: "#FFFFFF",
        mutedInk: "rgba(255, 255, 255, 0.84)",
        accent: "#7DD3FC",
        badgeBg: "#1B4FD8",
        badgeText: "#FFFFFF",
        isLight: false,
    };
}

function easeInOutCubic(t) {
    const x = Math.max(0, Math.min(1, t));
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function fitProductRect(img, boxX, boxY, boxW, boxH, scaleMult = 1) {
    const fit = Math.min(boxW / img.width, boxH / img.height) * scaleMult;
    const w = img.width * fit;
    const h = img.height * fit;
    return {
        x: boxX + (boxW - w) / 2,
        y: boxY + (boxH - h) / 2,
        w,
        h,
    };
}

function drawRoundedClippedImage(ctx, img, rect, radius = 34, filterStr = "none") {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(rect.x, rect.y, rect.w, rect.h, radius);
    ctx.clip();
    if (filterStr && filterStr !== "none") {
        ctx.filter = filterStr;
    }
    ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h);
    ctx.filter = "none";
    ctx.restore();
}

function drawEditorialBottomCopy(ctx, { title, priceLabel, ctaText, palette, centered = true }) {
    ctx.save();
    ctx.textAlign = centered ? "center" : "left";
    const x = centered ? 360 : 48;

    ctx.fillStyle = palette.ink;
    ctx.font = "800 44px Inter, system-ui, sans-serif";
    ctx.fillText(title.slice(0, 24), x, 1066);

    if (priceLabel) {
        ctx.fillStyle = palette.accent;
        ctx.font = "900 40px Inter, system-ui, sans-serif";
        ctx.fillText(priceLabel, x, 1126);
    }

    if (ctaText) {
        ctx.fillStyle = palette.mutedInk;
        ctx.font = "700 25px Inter, system-ui, sans-serif";
        ctx.fillText(ctaText.slice(0, 34), x, 1184);
    }
    ctx.restore();
}

function drawOptionalHeaderOverlays(ctx, { offerBadge, hookText, slideIdx, palette, centered = false }) {
    ctx.save();
    if (offerBadge) {
        const badgeText = offerBadge.slice(0, 24);
        ctx.font = "800 23px Inter, system-ui, sans-serif";
        const badgeW = Math.min(460, Math.max(180, ctx.measureText(badgeText).width + 56));
        const bx = centered ? (720 - badgeW) / 2 : 42;
        ctx.fillStyle = palette.badgeBg;
        ctx.beginPath();
        ctx.roundRect(bx, 68, badgeW, 52, 26);
        ctx.fill();
        ctx.fillStyle = palette.badgeText;
        ctx.textAlign = "center";
        ctx.fillText(badgeText, bx + badgeW / 2, 102);
    }

    if (slideIdx === 0 && hookText) {
        const cleanHook = hookText.slice(0, 32);
        const topY = offerBadge ? 138 : 74;
        ctx.fillStyle = palette.isLight ? "rgba(38, 20, 33, 0.08)" : "rgba(15, 25, 35, 0.72)";
        ctx.beginPath();
        ctx.roundRect(48, topY, 624, 66, 22);
        ctx.fill();
        ctx.fillStyle = palette.isLight ? palette.ink : "#FFFFFF";
        ctx.textAlign = "center";
        ctx.font = "800 29px Inter, system-ui, sans-serif";
        ctx.fillText(cleanHook, 360, topY + 43);
    }
    ctx.restore();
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

    const isViralTemplate = [
        "sketch-fill-reveal",
        "luxury-studio-float",
        "glass-wipe-reveal",
        "beat-drop-flash",
    ].includes(templateId);
    const framesPerSlide = loadedImages.length === 1 ? (isViralTemplate ? 84 : 60) : (isViralTemplate ? 54 : 42);
    const frameDelayMs = isViralTemplate ? 38 : 40;
    const endCardFrames = 24;
    const totalFrames = loadedImages.length * framesPerSlide + endCardFrames;
    let renderedFrames = 0;

    for (let slideIdx = 0; slideIdx < loadedImages.length; slideIdx += 1) {
        const { product, img } = loadedImages[slideIdx];
        const title = productName(product);
        const priceLabel = Number(product.price || 0) > 0 ? formatINR(product.price) : "";

        for (let frame = 0; frame < framesPerSlide; frame += 1) {
            const progress = frame / Math.max(1, framesPerSlide - 1);

            if (templateId === "sketch-fill-reveal") {
                // 1. Warm mauve-taupe editorial studio backdrop
                const bgGrad = ctx.createLinearGradient(0, 0, 720, 1280);
                bgGrad.addColorStop(0, "#E4D7D9");
                bgGrad.addColorStop(0.55, palette.bg);
                bgGrad.addColorStop(1, palette.bgEnd);
                ctx.fillStyle = bgGrad;
                ctx.fillRect(0, 0, 720, 1280);

                // Soft studio window light from top-left
                const spot = ctx.createRadialGradient(170, 210, 40, 240, 320, 640);
                spot.addColorStop(0, "rgba(255, 255, 255, 0.36)");
                spot.addColorStop(1, "rgba(255, 255, 255, 0)");
                ctx.fillStyle = spot;
                ctx.fillRect(0, 0, 720, 1280);

                const zoom = 0.98 + progress * 0.045;
                const rect = fitProductRect(img, 76, 210, 568, 700, zoom);

                // Grounded pedestal shadow
                ctx.save();
                ctx.fillStyle = "rgba(42, 20, 34, 0.22)";
                ctx.beginPath();
                ctx.ellipse(360, rect.y + rect.h + 24, rect.w * 0.38, 16, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();

                // Layer A: Monochrome sketched outline base
                drawRoundedClippedImage(ctx, img, rect, 38, "grayscale(100%) contrast(215%) brightness(112%)");

                // Subtle fine ink sketch border around base
                ctx.save();
                ctx.strokeStyle = "rgba(38, 20, 33, 0.30)";
                ctx.lineWidth = 2.5;
                ctx.beginPath();
                ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 38);
                ctx.stroke();
                ctx.restore();

                // Layer B: Rising liquid sine-wave meniscus revealing vibrant full-color product
                const rawFill = (progress - 0.1) / 0.66;
                const fillP = easeInOutCubic(rawFill);
                if (fillP > 0.005) {
                    const waveY = rect.y + rect.h * (1 - fillP);
                    const amp = Math.sin(Math.min(1, fillP) * Math.PI) * 16;

                    ctx.save();
                    // Intersect rounded product frame with rising liquid wave region
                    ctx.beginPath();
                    ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 38);
                    ctx.clip();

                    ctx.beginPath();
                    ctx.moveTo(rect.x - 10, rect.y + rect.h + 12);
                    ctx.lineTo(rect.x - 10, waveY);
                    const steps = 28;
                    for (let i = 0; i <= steps; i += 1) {
                        const t = i / steps;
                        const px = rect.x - 10 + (rect.w + 20) * t;
                        const py = waveY
                            + Math.sin(t * Math.PI * 3 + progress * 16) * amp
                            + Math.cos(t * Math.PI * 5 - progress * 10) * (amp * 0.35);
                        ctx.lineTo(px, py);
                    }
                    ctx.lineTo(rect.x + rect.w + 10, rect.y + rect.h + 12);
                    ctx.closePath();
                    ctx.clip();

                    ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h);

                    // Glossy liquid rim highlight along the wave crest while rising
                    if (fillP < 0.99) {
                        ctx.beginPath();
                        for (let i = 0; i <= steps; i += 1) {
                            const t = i / steps;
                            const px = rect.x - 10 + (rect.w + 20) * t;
                            const py = waveY
                                + Math.sin(t * Math.PI * 3 + progress * 16) * amp
                                + Math.cos(t * Math.PI * 5 - progress * 10) * (amp * 0.35);
                            if (i === 0) ctx.moveTo(px, py);
                            else ctx.lineTo(px, py);
                        }
                        ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
                        ctx.lineWidth = 6;
                        ctx.stroke();

                        ctx.strokeStyle = "rgba(106, 30, 85, 0.30)";
                        ctx.lineWidth = 14;
                        ctx.stroke();
                    }
                    ctx.restore();
                }

                // Layer C: Specular gloss sweep after reveal completes
                if (progress > 0.74) {
                    const shineP = (progress - 0.74) / 0.26;
                    ctx.save();
                    ctx.beginPath();
                    ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 38);
                    ctx.clip();
                    const sx = rect.x - rect.w * 0.5 + (rect.w * 2) * shineP;
                    const gloss = ctx.createLinearGradient(sx - 90, rect.y, sx + 90, rect.y + rect.h * 0.5);
                    gloss.addColorStop(0, "rgba(255,255,255,0)");
                    gloss.addColorStop(0.5, "rgba(255,255,255,0.42)");
                    gloss.addColorStop(1, "rgba(255,255,255,0)");
                    ctx.fillStyle = gloss;
                    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
                    ctx.restore();
                }

                drawOptionalHeaderOverlays(ctx, { offerBadge, hookText, slideIdx, palette, centered: true });
                drawEditorialBottomCopy(ctx, { title, priceLabel, ctaText: ctaText || "DM to order", palette, centered: true });
            } else if (templateId === "luxury-studio-float") {
                // Warm ivory & champagne studio backdrop
                const bgGrad = ctx.createRadialGradient(360, 420, 60, 360, 640, 860);
                bgGrad.addColorStop(0, "#FFFDF9");
                bgGrad.addColorStop(0.55, palette.bg);
                bgGrad.addColorStop(1, palette.bgEnd);
                ctx.fillStyle = bgGrad;
                ctx.fillRect(0, 0, 720, 1280);

                // Subtle champagne studio halo
                const halo = ctx.createRadialGradient(360, 560, 30, 360, 560, 340);
                halo.addColorStop(0, "rgba(235, 204, 144, 0.28)");
                halo.addColorStop(1, "rgba(235, 204, 144, 0)");
                ctx.fillStyle = halo;
                ctx.fillRect(0, 0, 720, 1280);

                const floatOffset = Math.sin(progress * Math.PI * 2) * 18;
                const scaleBreath = 0.99 + Math.sin(progress * Math.PI) * 0.035;
                const baseRect = fitProductRect(img, 84, 218, 552, 680, scaleBreath);
                const rect = { ...baseRect, y: baseRect.y + floatOffset };

                // Breathing pedestal shadow
                const shadowFactor = 1 - floatOffset / 120;
                ctx.save();
                ctx.fillStyle = `rgba(38, 28, 16, ${0.14 + (shadowFactor - 0.85) * 0.22})`;
                ctx.beginPath();
                ctx.ellipse(360, baseRect.y + baseRect.h + 36, baseRect.w * 0.34 * shadowFactor, 15 * shadowFactor, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();

                drawRoundedClippedImage(ctx, img, rect, 38);

                // Subtle diagonal golden sheen sweep
                ctx.save();
                ctx.beginPath();
                ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 38);
                ctx.clip();
                const sheenX = rect.x - rect.w * 0.6 + (rect.w * 2.2) * progress;
                const sheen = ctx.createLinearGradient(sheenX - 75, rect.y, sheenX + 75, rect.y + rect.h * 0.65);
                sheen.addColorStop(0, "rgba(255,255,255,0)");
                sheen.addColorStop(0.5, "rgba(255,250,235,0.34)");
                sheen.addColorStop(1, "rgba(255,255,255,0)");
                ctx.fillStyle = sheen;
                ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
                ctx.restore();

                // Hairline champagne editorial rim
                ctx.save();
                ctx.strokeStyle = "rgba(159, 114, 34, 0.28)";
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 38);
                ctx.stroke();
                ctx.restore();

                drawOptionalHeaderOverlays(ctx, { offerBadge, hookText, slideIdx, palette, centered: true });
                drawEditorialBottomCopy(ctx, { title, priceLabel, ctaText: ctaText || "Shop now · DM", palette, centered: true });
            } else if (templateId === "glass-wipe-reveal") {
                // Deep obsidian studio with subtle ambient glow
                const bgGrad = ctx.createLinearGradient(0, 0, 720, 1280);
                bgGrad.addColorStop(0, palette.bg);
                bgGrad.addColorStop(0.5, palette.bgEnd);
                bgGrad.addColorStop(1, "#050A17");
                ctx.fillStyle = bgGrad;
                ctx.fillRect(0, 0, 720, 1280);

                // Soft blurred ambient product halo
                ctx.save();
                ctx.globalAlpha = 0.18;
                ctx.filter = "blur(28px)";
                const ambScale = Math.max(720 / img.width, 1280 / img.height);
                ctx.drawImage(img, (720 - img.width * ambScale) / 2, (1280 - img.height * ambScale) / 2, img.width * ambScale, img.height * ambScale);
                ctx.filter = "none";
                ctx.restore();

                const rect = fitProductRect(img, 76, 224, 568, 690, 0.99 + progress * 0.035);

                // Frosted dim base
                drawRoundedClippedImage(ctx, img, rect, 36, "grayscale(72%) brightness(58%) contrast(115%)");

                // Angled left-to-right frosted-glass reveal
                const wipeP = easeInOutCubic((progress - 0.08) / 0.68);
                const sweepX = rect.x - 110 + (rect.w + 260) * wipeP;
                const slant = 95;

                ctx.save();
                ctx.beginPath();
                ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 36);
                ctx.clip();

                ctx.beginPath();
                ctx.moveTo(rect.x - 140, rect.y - 20);
                ctx.lineTo(sweepX, rect.y - 20);
                ctx.lineTo(sweepX - slant, rect.y + rect.h + 20);
                ctx.lineTo(rect.x - 140, rect.y + rect.h + 20);
                ctx.closePath();
                ctx.clip();

                ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h);
                ctx.restore();

                // Glowing glass bar traveling along wipe edge
                if (wipeP > 0.01 && wipeP < 0.99) {
                    ctx.save();
                    ctx.beginPath();
                    ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 36);
                    ctx.clip();

                    const beamGrad = ctx.createLinearGradient(sweepX - 55, rect.y, sweepX + 45, rect.y);
                    beamGrad.addColorStop(0, "rgba(125, 211, 252, 0)");
                    beamGrad.addColorStop(0.45, "rgba(255, 255, 255, 0.68)");
                    beamGrad.addColorStop(0.7, "rgba(125, 211, 252, 0.45)");
                    beamGrad.addColorStop(1, "rgba(125, 211, 252, 0)");
                    ctx.fillStyle = beamGrad;
                    ctx.beginPath();
                    ctx.moveTo(sweepX - 50, rect.y - 10);
                    ctx.lineTo(sweepX + 44, rect.y - 10);
                    ctx.lineTo(sweepX + 44 - slant, rect.y + rect.h + 10);
                    ctx.lineTo(sweepX - 50 - slant, rect.y + rect.h + 10);
                    ctx.closePath();
                    ctx.fill();
                    ctx.restore();
                }

                // Crisp glass rim
                ctx.save();
                ctx.strokeStyle = "rgba(148, 197, 255, 0.34)";
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 36);
                ctx.stroke();
                ctx.restore();

                drawOptionalHeaderOverlays(ctx, { offerBadge, hookText, slideIdx, palette, centered: true });
                drawEditorialBottomCopy(ctx, { title, priceLabel, ctaText: ctaText || "DM for details", palette, centered: true });
            } else if (templateId === "beat-drop-flash") {
                // Midnight violet with elastic beat-zoom pops
                const bgGrad = ctx.createRadialGradient(360, 480, 50, 360, 620, 820);
                bgGrad.addColorStop(0, "#311757");
                bgGrad.addColorStop(0.55, palette.bgEnd);
                bgGrad.addColorStop(1, palette.bg);
                ctx.fillStyle = bgGrad;
                ctx.fillRect(0, 0, 720, 1280);

                const beatPeriod = 14;
                const beatPhase = (frame % beatPeriod) / beatPeriod;
                const beatImpulse = Math.exp(-beatPhase * 5.2);
                const beatScale = 0.97 + 0.095 * beatImpulse;

                // Expanding neon pulse ring on each beat
                ctx.save();
                const ringR = 230 + beatPhase * 170;
                ctx.strokeStyle = `rgba(251, 113, 133, ${(1 - beatPhase) * 0.55})`;
                ctx.lineWidth = 5 * (1 - beatPhase) + 1.5;
                ctx.beginPath();
                ctx.arc(360, 560, ringR, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();

                const rect = fitProductRect(img, 84, 224, 552, 680, beatScale);
                drawRoundedClippedImage(ctx, img, rect, 36);

                // Luminous neon beat rim flash
                ctx.save();
                ctx.strokeStyle = `rgba(251, 113, 133, ${0.28 + beatImpulse * 0.62})`;
                ctx.lineWidth = 3 + beatImpulse * 4;
                ctx.beginPath();
                ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 36);
                ctx.stroke();
                ctx.restore();

                drawOptionalHeaderOverlays(ctx, { offerBadge, hookText, slideIdx, palette, centered: true });
                drawEditorialBottomCopy(ctx, { title, priceLabel, ctaText: ctaText || "DM to order now", palette, centered: true });
            } else {
                // Classic promo templates — uncropped hero over soft ambient backdrop
                const bgGrad = ctx.createLinearGradient(0, 0, 720, 1280);
                bgGrad.addColorStop(0, palette.bg);
                bgGrad.addColorStop(1, palette.bgEnd);
                ctx.fillStyle = bgGrad;
                ctx.fillRect(0, 0, 720, 1280);

                // Soft blurred ambient fill
                ctx.save();
                ctx.globalAlpha = 0.28;
                ctx.filter = "blur(24px)";
                const ambScale = Math.max(720 / img.width, 1280 / img.height);
                ctx.drawImage(img, (720 - img.width * ambScale) / 2, (1280 - img.height * ambScale) / 2, img.width * ambScale, img.height * ambScale);
                ctx.filter = "none";
                ctx.restore();

                const zoom = 0.98 + progress * 0.055;
                const rect = fitProductRect(img, 64, 232, 592, 688, zoom);
                drawRoundedClippedImage(ctx, img, rect, 34);

                const grad = ctx.createLinearGradient(0, 820, 0, 1280);
                grad.addColorStop(0, "rgba(5,10,20,0)");
                grad.addColorStop(1, "rgba(5,10,20,0.88)");
                ctx.fillStyle = grad;
                ctx.fillRect(0, 820, 720, 460);

                drawOptionalHeaderOverlays(ctx, { offerBadge, hookText, slideIdx, palette, centered: false });
                drawEditorialBottomCopy(ctx, { title, priceLabel, ctaText: ctaText || "DM to order", palette, centered: false });
            }

            renderedFrames += 1;
            onProgress(Math.min(92, Math.round((renderedFrames / totalFrames) * 92)));
            await new Promise((resolve) => setTimeout(resolve, frameDelayMs));
        }
    }

    // End CTA card
    for (let frame = 0; frame < endCardFrames; frame += 1) {
        const bgGrad = ctx.createLinearGradient(0, 0, 720, 1280);
        bgGrad.addColorStop(0, palette.bg);
        bgGrad.addColorStop(1, palette.bgEnd);
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, 720, 1280);
        ctx.textAlign = "center";
        ctx.fillStyle = palette.accent;
        ctx.font = "800 30px Inter, system-ui, sans-serif";
        ctx.fillText((offerBadge || "SHOP NOW").toUpperCase().slice(0, 26), 360, 520);
        ctx.fillStyle = palette.ink;
        ctx.font = "900 52px Inter, system-ui, sans-serif";
        ctx.fillText((ctaText || "DM to order today").slice(0, 24), 360, 616);
        ctx.font = "600 25px Inter, system-ui, sans-serif";
        ctx.fillStyle = palette.mutedInk;
        ctx.fillText("Created with ORVA", 360, 696);
        ctx.textAlign = "left";
        renderedFrames += 1;
        onProgress(Math.min(96, Math.round((renderedFrames / totalFrames) * 96)));
        await new Promise((resolve) => setTimeout(resolve, 40));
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
    const defaultMusicTrack = useMemo(
        () => reelMusicLibrary.find((t) => t.style === reelTemplates[0].musicStyle) || reelMusicLibrary[0],
        []
    );
    const [templateId, setTemplateId] = useState(reelTemplates[0].id);
    const [musicUrl, setMusicUrl] = useState(defaultMusicTrack.url);
    const [musicName, setMusicName] = useState(defaultMusicTrack.name);
    const [hookText, setHookText] = useState(reelTemplates[0].hookText);
    const [offerBadge, setOfferBadge] = useState(reelTemplates[0].viral ? "" : "New Arrival");
    const [ctaText, setCtaText] = useState(reelTemplates[0].ctaText);
    const [caption, setCaption] = useState("");
    const [writingAi, setWritingAi] = useState(false);
    const [showMoreOptions, setShowMoreOptions] = useState(false);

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

    const applyTemplate = useCallback((tpl, { syncMusic = false } = {}) => {
        if (!tpl) return;
        setTemplateId(tpl.id);
        setHookText(tpl.hookText || "");
        setCtaText(tpl.ctaText || "DM to order");
        setOfferBadge(tpl.viral ? "" : tpl.name);
        if (syncMusic) {
            const matchingTracks = reelMusicLibrary.filter((m) => m.style === tpl.musicStyle);
            const pool = matchingTracks.length ? matchingTracks : reelMusicLibrary;
            const picked = pool[Math.floor(Math.random() * pool.length)];
            if (picked) {
                setMusicUrl(picked.url);
                setMusicName(picked.name);
                return picked.name;
            }
        }
        return "";
    }, []);

    const handleSurpriseMe = useCallback(() => {
        const otherTemplates = reelTemplates.filter((t) => t.id !== templateId);
        const viralOthers = otherTemplates.filter((t) => t.viral);
        const pool = viralOthers.length && Math.random() < 0.75 ? viralOthers : otherTemplates;
        const chosen = pool[Math.floor(Math.random() * pool.length)] || reelTemplates[0];
        const trackName = applyTemplate(chosen, { syncMusic: true });
        setMessage({
            type: "success",
            text: `Surprise style: ${chosen.name}${trackName ? ` + ${trackName}` : ""}!`,
        });
    }, [applyTemplate, templateId]);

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
            const result = await uploadVideoFileDirect(file, { label: file.name, token });
            setUploadedVideoUrl(result.url);
            setFinalVideoUrl(result.url);
            setSourceMode("video");
            setMessage({ type: "success", text: "Video uploaded! Ready for Step 2." });
        } catch (err) {
            setMessage({ type: "error", text: err?.message || "Could not upload video." });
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
            const videoFile = new File([blob], `orva-reel-${Date.now()}.webm`, { type: "video/webm" });

            try {
                const uploadData = await uploadVideoFileDirect(videoFile, { label: activeTemplate.id, token });
                setFinalVideoUrl(uploadData.url);
                setMessage({ type: "success", text: "Your Reel is generated and ready to publish!" });
            } catch (uploadErr) {
                // Still allow local preview & download if upload fails
                const localUrl = URL.createObjectURL(blob);
                setFinalVideoUrl(localUrl);
                setMessage({ type: "warning", text: uploadErr?.message || "Reel generated locally for download. Upload failed for direct publishing." });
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
                title="Reel Studio"
                description="Pick product photos or upload a video, choose a style & music, generate your reel, and publish to Instagram & Facebook."
            >
                <FeedbackMessage type={message.type} className="mb-4">{message.text}</FeedbackMessage>

                {/* 3-Step Visual Stepper */}
                <div className="mb-4 grid grid-cols-3 gap-1.5 rounded-2xl border border-[var(--border)] bg-[color:var(--liquid-glass)] p-1.5 shadow-sm backdrop-blur-xl sm:mb-6 sm:gap-3 sm:p-2">
                    {[
                        { num: 1, shortLabel: "Pick", label: "Choose Media" },
                        { num: 2, shortLabel: "Style", label: "Style & Generate" },
                        { num: 3, shortLabel: "Publish", label: "Publish IG & FB" },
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
                                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-1.5 py-2 text-[11px] font-bold transition sm:gap-2 sm:px-2 sm:py-3 sm:text-sm ${
                                    active
                                        ? "bg-[linear-gradient(135deg,#1b4fd8,#3b72f6)] text-white shadow-md shadow-blue-600/25"
                                        : completed
                                            ? "bg-[var(--success-bg)] text-[var(--success)]"
                                            : "text-[var(--mid)] hover:bg-[var(--surface)]"
                                }`}
                            >
                                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-black sm:h-6 sm:w-6 sm:text-xs ${active ? "bg-white/20 text-white" : completed ? "bg-[var(--success)] text-white" : "bg-[var(--surface)] text-[var(--ink)]"}`}>
                                    {completed ? <Check className="h-3 w-3 sm:h-3.5 sm:w-3.5" /> : item.num}
                                </span>
                                <span className="whitespace-nowrap sm:hidden">{item.shortLabel}</span>
                                <span className="hidden truncate sm:inline">{item.label}</span>
                            </button>
                        );
                    })}
                </div>

                {/* STEP 1: Tap-and-Go Media Picker */}
                {step === 1 ? (
                    <section className="dashboard-panel p-3.5 sm:p-6">
                        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1 sm:gap-3 sm:border-0 sm:bg-transparent sm:p-0">
                            <button
                                type="button"
                                onClick={() => setSourceMode("products")}
                                className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-extrabold transition sm:justify-start sm:gap-4 sm:rounded-2xl sm:border-2 sm:p-4 sm:text-left sm:text-sm ${
                                    sourceMode === "products"
                                        ? "bg-[var(--accent)] text-white shadow-sm sm:border-[var(--accent)] sm:bg-[var(--accent-light)] sm:text-[var(--ink)]"
                                        : "text-[var(--mid)] sm:border-[var(--border)] sm:bg-[var(--white)] sm:hover:border-blue-300"
                                }`}
                            >
                                <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent)] text-white sm:flex">
                                    <ImagePlus className="h-5 w-5" />
                                </span>
                                <ImagePlus className="h-4 w-4 sm:hidden" />
                                <div>
                                    <p className="font-bold">My Products</p>
                                    <p className="hidden text-xs text-[var(--mid)] sm:block">Tap 1–8 product photos</p>
                                </div>
                            </button>

                            <button
                                type="button"
                                onClick={() => setSourceMode("video")}
                                className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-extrabold transition sm:justify-start sm:gap-4 sm:rounded-2xl sm:border-2 sm:p-4 sm:text-left sm:text-sm ${
                                    sourceMode === "video"
                                        ? "bg-[var(--accent)] text-white shadow-sm sm:border-[var(--accent)] sm:bg-[var(--accent-light)] sm:text-[var(--ink)]"
                                        : "text-[var(--mid)] sm:border-[var(--border)] sm:bg-[var(--white)] sm:hover:border-blue-300"
                                }`}
                            >
                                <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-600 text-white sm:flex">
                                    <Film className="h-5 w-5" />
                                </span>
                                <Film className="h-4 w-4 sm:hidden" />
                                <div>
                                    <p className="font-bold">Upload Video</p>
                                    <p className="hidden text-xs text-[var(--mid)] sm:block">Pick MP4 or MOV from device</p>
                                </div>
                            </button>
                        </div>

                        {sourceMode === "products" ? (
                            <div className="mt-3.5 sm:mt-6">
                                {loading ? (
                                    <div className="flex items-center gap-2 py-10 text-sm text-[var(--mid)]">
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                        Loading products...
                                    </div>
                                ) : !products.length ? (
                                    <EmptyState
                                        icon={ImagePlus}
                                        title="No product photos yet"
                                        description="Upload product photos first to create reels in one tap."
                                        action={
                                            <div className="mt-4 flex justify-center">
                                                <Link href="/dashboard/upload-inventory/photos" className="btn-liquid">
                                                    Upload Products
                                                </Link>
                                            </div>
                                        }
                                    />
                                ) : (
                                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-3 sm:gap-3 md:grid-cols-4 lg:grid-cols-5">
                                        {products.map((product) => {
                                            const idx = selectedProductIds.indexOf(product.id);
                                            const selected = idx >= 0;
                                            const img = product.cleaned_image_url || product.image_url;
                                            return (
                                                <button
                                                    key={product.id}
                                                    type="button"
                                                    onClick={() => toggleProduct(product.id)}
                                                    className={`group relative cursor-pointer overflow-hidden rounded-2xl border-2 p-1.5 text-left transition active:scale-95 sm:p-2 ${
                                                        selected
                                                            ? "border-[var(--accent)] bg-[var(--accent-light)] shadow-md"
                                                            : "border-[var(--border)] bg-[var(--white)] hover:border-blue-300"
                                                    }`}
                                                >
                                                    <div className="relative aspect-square overflow-hidden rounded-xl bg-[var(--surface)] p-0.5 sm:p-1">
                                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                                        <img src={img} alt={productName(product)} className="h-full w-full rounded-lg object-contain" />
                                                        <span className={`absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-black shadow sm:h-7 sm:w-7 sm:text-xs ${selected ? "bg-[var(--accent)] text-white" : "bg-white/95 text-slate-700"}`}>
                                                            {selected ? idx + 1 : "+"}
                                                        </span>
                                                    </div>
                                                    <p className="mt-1.5 truncate text-[11px] font-bold text-[var(--ink)] sm:text-xs">{productName(product)}</p>
                                                    <p className="text-[11px] font-extrabold text-[var(--accent)] sm:text-xs">{formatINR(product.price || 0)}</p>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="mt-4 sm:mt-6">
                                <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--surface)] px-5 py-8 text-center transition hover:border-[var(--accent)] hover:bg-[var(--accent-light)] sm:rounded-3xl sm:py-10">
                                    {uploadingVideo ? (
                                        <Loader2 className="h-8 w-8 animate-spin text-[var(--accent)] sm:h-10 sm:w-10" />
                                    ) : (
                                        <Upload className="h-8 w-8 text-[var(--accent)] sm:h-10 sm:w-10" />
                                    )}
                                    <span className="mt-2.5 text-sm font-bold text-[var(--ink)] sm:text-base">
                                        {uploadingVideo ? "Uploading video..." : uploadedVideoUrl ? "Video ready — tap to replace" : "Tap to choose video"}
                                    </span>
                                    <span className="mt-0.5 text-xs text-[var(--mid)]">Any phone camera video format &amp; size (auto-optimized for Reels)</span>
                                    <input type="file" accept="video/*,.mov,.mp4,.webm,.mkv,.avi,.3gp,.3g2,.m4v,.mpeg,.mpg,.ogv,.wmv,.flv,.ts,.mts" className="sr-only" disabled={uploadingVideo} onChange={handleUploadVideo} />
                                </label>
                                {uploadedVideoUrl ? (
                                    <div className="mx-auto mt-4 max-w-[210px] overflow-hidden rounded-2xl border border-[var(--border)] bg-slate-950 shadow-xl sm:max-w-[260px]">
                                        <video src={uploadedVideoUrl} controls playsInline className="aspect-[9/16] w-full object-cover" />
                                    </div>
                                ) : null}
                            </div>
                        )}

                        {/* Sticky Bottom Next Bar on Mobile with Selected Thumbnails */}
                        <div className="sticky bottom-[5.25rem] z-20 mt-4 flex items-center justify-between gap-2 rounded-2xl border border-blue-200 bg-[color:var(--white)]/95 p-3 shadow-xl backdrop-blur-xl sm:static sm:mt-6 sm:border-0 sm:border-t sm:border-[var(--border)] sm:bg-transparent sm:p-0 sm:pt-5 sm:shadow-none">
                            {sourceMode === "products" && selectedProducts.length > 0 ? (
                                <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pr-1">
                                    {selectedProducts.map((item, idx) => (
                                        <div key={item.id} className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)] sm:h-11 sm:w-11">
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img src={item.cleaned_image_url || item.image_url} alt={productName(item)} className="h-full w-full object-contain" />
                                            <span className="absolute left-0.5 top-0.5 rounded bg-slate-950/80 px-1 text-[8px] font-bold text-white">{idx + 1}</span>
                                            <button
                                                type="button"
                                                onClick={() => toggleProduct(item.id)}
                                                className="absolute bottom-0 right-0 rounded-tl bg-red-600/90 px-1 text-[9px] font-bold text-white"
                                                aria-label={`Remove ${productName(item)}`}
                                            >
                                                ×
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <p className="text-xs font-bold text-[var(--mid)] sm:text-sm">
                                    {sourceMode === "products"
                                        ? "Tap 1–8 products"
                                        : uploadedVideoUrl
                                            ? "Video ready ✓"
                                            : "Pick a video"}
                                </p>
                            )}
                            <button
                                type="button"
                                disabled={sourceMode === "products" ? selectedProducts.length === 0 : !uploadedVideoUrl || uploadingVideo}
                                onClick={goToStep2}
                                className="btn-liquid shrink-0 px-4 py-2.5 text-xs sm:px-5 sm:py-3 sm:text-sm"
                            >
                                Next ({sourceMode === "products" ? selectedProducts.length : uploadedVideoUrl ? 1 : 0})
                                <ArrowRight className="h-4 w-4" />
                            </button>
                        </div>
                    </section>
                ) : null}

                {/* STEP 2: Preview FIRST on Mobile + Template Strip & Music Dropdown */}
                {step === 2 ? (
                    <div className="grid gap-4 lg:grid-cols-[1fr_330px] lg:gap-6">
                        {/* Live 9:16 Reel Demo — ALWAYS VISIBLE FIRST ON MOBILE! */}
                        <aside className="dashboard-panel order-first mx-auto h-fit w-full p-3.5 sm:p-4 lg:order-last lg:max-w-[330px]">
                            <div className="mb-2 flex items-center justify-between">
                                <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[var(--accent)]">Live Reel Demo</p>
                                <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-[10px] font-bold text-[var(--mid)]">
                                    {activeTemplate.name}
                                </span>
                            </div>
                            <div
                                className="relative mx-auto aspect-[9/16] max-w-[195px] overflow-hidden rounded-[1.6rem] border border-[var(--border)] shadow-2xl sm:max-w-[260px] sm:rounded-[2rem] lg:max-w-none"
                                style={{ background: activePalette.previewGradient || activePalette.bg }}
                            >
                                {sourceMode === "video" && uploadedVideoUrl ? (
                                    <video src={uploadedVideoUrl} className="h-full w-full object-cover" muted autoPlay loop playsInline />
                                ) : previewProduct ? (
                                    (() => {
                                        const previewImg = previewProduct.cleaned_image_url || previewProduct.image_url;
                                        const isCenteredCopy = Boolean(activeTemplate.viral);
                                        return (
                                            <>
                                                {/* Soft ambient halo for dark templates */}
                                                {!activePalette.isLight ? (
                                                    /* eslint-disable-next-line @next/next/no-img-element */
                                                    <img
                                                        src={previewImg}
                                                        alt=""
                                                        aria-hidden="true"
                                                        className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-20 blur-xl"
                                                    />
                                                ) : null}

                                                {/* Top Optional Badge / Hook */}
                                                {offerBadge.trim() ? (
                                                    <span
                                                        className={`absolute top-3 z-20 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold shadow sm:top-4 sm:px-3 sm:py-1 sm:text-xs ${
                                                            isCenteredCopy ? "left-1/2 -translate-x-1/2 whitespace-nowrap" : "left-3 sm:left-4"
                                                        }`}
                                                        style={{ background: activePalette.badgeBg, color: activePalette.badgeText }}
                                                    >
                                                        {offerBadge.trim()}
                                                    </span>
                                                ) : null}
                                                {hookText.trim() ? (
                                                    <div
                                                        className={`absolute inset-x-3 z-20 rounded-xl px-2.5 py-1 text-center text-[11px] font-bold backdrop-blur sm:inset-x-4 sm:rounded-2xl sm:px-3 sm:py-1.5 sm:text-xs ${
                                                            offerBadge.trim() ? "top-10 sm:top-13" : "top-3.5 sm:top-5"
                                                        } ${activePalette.isLight ? "bg-black/8 text-[#261421]" : "bg-slate-950/65 text-white"}`}
                                                    >
                                                        {hookText.trim()}
                                                    </div>
                                                ) : null}

                                                {/* Center Animated Product Hero (Uncropped!) */}
                                                <div className="absolute inset-x-4 bottom-[26%] top-[16%] flex items-center justify-center sm:inset-x-5">
                                                    {templateId === "sketch-fill-reveal" ? (
                                                        <div className="relative flex h-full w-full items-center justify-center">
                                                            <div className="relative aspect-square max-h-full w-full overflow-hidden rounded-2xl border border-[#261421]/25 shadow-lg sm:rounded-3xl">
                                                                {/* Sketched monochrome base */}
                                                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                                                <img
                                                                    src={previewImg}
                                                                    alt={productName(previewProduct)}
                                                                    className="h-full w-full object-contain [filter:grayscale(100%)_contrast(215%)_brightness(112%)]"
                                                                />
                                                                {/* Rising liquid full-color fill */}
                                                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                                                <img
                                                                    src={previewImg}
                                                                    alt=""
                                                                    aria-hidden="true"
                                                                    className="orva-preview-sketch-fill absolute inset-0 h-full w-full object-contain"
                                                                />
                                                                {/* Glossy liquid meniscus shimmer */}
                                                                <div className="orva-preview-sketch-wave pointer-events-none absolute inset-x-0 h-2 bg-gradient-to-b from-white/95 via-[#6A1E55]/40 to-transparent blur-[1px]" />
                                                            </div>
                                                            <div className="pointer-events-none absolute -bottom-2.5 h-3 w-3/4 rounded-full bg-[#261421]/20 blur-sm" />
                                                        </div>
                                                    ) : templateId === "luxury-studio-float" ? (
                                                        <div className="relative flex h-full w-full flex-col items-center justify-center">
                                                            <div className="orva-preview-studio-float relative aspect-square max-h-full w-full overflow-hidden rounded-2xl border border-amber-700/20 shadow-xl sm:rounded-3xl">
                                                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                                                <img
                                                                    src={previewImg}
                                                                    alt={productName(previewProduct)}
                                                                    className="h-full w-full object-contain"
                                                                />
                                                            </div>
                                                            <div className="orva-preview-studio-shadow pointer-events-none mt-2 h-2.5 w-2/3 rounded-full bg-stone-900/35 blur-sm" />
                                                        </div>
                                                    ) : templateId === "glass-wipe-reveal" ? (
                                                        <div className="relative aspect-square max-h-full w-full overflow-hidden rounded-2xl border border-sky-300/30 shadow-xl sm:rounded-3xl">
                                                            {/* Frosted dim base */}
                                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                                            <img
                                                                src={previewImg}
                                                                alt={productName(previewProduct)}
                                                                className="h-full w-full object-contain [filter:grayscale(72%)_brightness(58%)]"
                                                            />
                                                            {/* Crisp revealed color layer */}
                                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                                            <img
                                                                src={previewImg}
                                                                alt=""
                                                                aria-hidden="true"
                                                                className="orva-preview-glass-reveal absolute inset-0 h-full w-full object-contain"
                                                            />
                                                            {/* Sweeping frosted glass beam */}
                                                            <div className="orva-preview-glass-beam pointer-events-none absolute inset-y-0 w-10 -skew-x-12 bg-gradient-to-r from-transparent via-white/75 to-sky-300/40 blur-[2px]" />
                                                        </div>
                                                    ) : templateId === "beat-drop-flash" ? (
                                                        <div className="relative flex h-full w-full items-center justify-center">
                                                            <div className="orva-preview-beat-ring pointer-events-none absolute h-32 w-32 rounded-full border-2 border-rose-400/70 sm:h-44 sm:w-44" />
                                                            <div className="orva-preview-beat-pop relative aspect-square max-h-full w-full overflow-hidden rounded-2xl border-2 border-rose-400/60 shadow-xl sm:rounded-3xl">
                                                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                                                <img
                                                                    src={previewImg}
                                                                    alt={productName(previewProduct)}
                                                                    className="h-full w-full object-contain"
                                                                />
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <div className="relative aspect-square max-h-full w-full overflow-hidden rounded-2xl shadow-xl sm:rounded-3xl">
                                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                                            <img
                                                                src={previewImg}
                                                                alt={productName(previewProduct)}
                                                                className="h-full w-full object-contain"
                                                            />
                                                        </div>
                                                    )}
                                                </div>

                                                {/* Bottom Editorial Copy */}
                                                {!activePalette.isLight ? (
                                                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-transparent" />
                                                ) : null}
                                                <div className={`absolute inset-x-3 bottom-3 z-20 sm:inset-x-4 sm:bottom-4 ${isCenteredCopy ? "text-center" : "text-left"}`}>
                                                    <p className="truncate text-xs font-extrabold sm:text-base" style={{ color: activePalette.ink }}>
                                                        {productName(previewProduct)}
                                                    </p>
                                                    {Number(previewProduct.price || 0) > 0 ? (
                                                        <p className="text-xs font-black sm:text-sm" style={{ color: activePalette.accent }}>
                                                            {formatINR(previewProduct.price)}
                                                        </p>
                                                    ) : null}
                                                    <p className="mt-0.5 text-[10px] font-bold sm:text-xs" style={{ color: activePalette.mutedInk }}>
                                                        {ctaText || "DM to order"}
                                                    </p>
                                                    {musicUrl ? (
                                                        <p
                                                            className={`mt-1.5 inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold backdrop-blur sm:px-2.5 sm:py-0.5 sm:text-[11px] ${
                                                                activePalette.isLight ? "bg-black/10 text-[#261421]" : "bg-white/15 text-white"
                                                            }`}
                                                        >
                                                            <Volume2 className="h-2.5 w-2.5 shrink-0 sm:h-3 sm:w-3" /> <span className="truncate">{musicName}</span>
                                                        </p>
                                                    ) : null}
                                                </div>
                                            </>
                                        );
                                    })()
                                ) : null}
                            </div>
                        </aside>

                        <section className="dashboard-panel space-y-4 p-4 sm:p-6">
                            {sourceMode === "products" ? (
                                <>
                                    <div>
                                        <div className="mb-2 flex items-center justify-between gap-2">
                                            <label className="field-label mb-0 whitespace-nowrap text-[11px] sm:text-xs">Reel Style · Free</label>
                                            <button
                                                type="button"
                                                onClick={handleSurpriseMe}
                                                className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-blue-200 bg-[var(--accent-light)] px-2.5 py-1 text-[11px] font-extrabold text-[var(--accent)] transition hover:bg-blue-100 active:scale-95 sm:px-3 sm:text-xs"
                                            >
                                                <Shuffle className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                                                Surprise Me
                                            </button>
                                        </div>
                                        <div className="flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1.5 sm:grid sm:grid-cols-2 sm:gap-2.5 sm:overflow-visible md:grid-cols-4">
                                            {reelTemplates.map((tpl) => {
                                                const active = tpl.id === templateId;
                                                return (
                                                    <button
                                                        key={tpl.id}
                                                        type="button"
                                                        onClick={() => applyTemplate(tpl)}
                                                        className={`w-[152px] shrink-0 snap-start cursor-pointer rounded-2xl border-2 p-2.5 text-left transition active:scale-95 sm:w-auto sm:p-3 ${
                                                            active
                                                                ? "border-[var(--accent)] bg-[var(--accent-light)] shadow-sm"
                                                                : "border-[var(--border)] bg-[var(--white)] hover:border-blue-300"
                                                        }`}
                                                    >
                                                        <span
                                                            className={`dashboard-badge text-[10px] ${
                                                                tpl.viral
                                                                    ? "bg-gradient-to-r from-fuchsia-600 to-indigo-600 text-white"
                                                                    : "badge-blue"
                                                            }`}
                                                        >
                                                            {tpl.styleLabel}
                                                        </span>
                                                        <p className="mt-1.5 line-clamp-2 text-[11px] font-extrabold leading-snug text-[var(--ink)] sm:text-xs">{tpl.name}</p>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    <MusicPicker
                                        selectedUrl={musicUrl}
                                        selectedName={musicName}
                                        onChange={({ url, name }) => {
                                            setMusicUrl(url);
                                            setMusicName(name);
                                        }}
                                        onFeedback={setMessage}
                                        label="Reel Music"
                                        helper="Pick a track from the dropdown, tap ▶ to preview, or upload your own MP3."
                                    />

                                    {/* Collapsible Extra Options on Mobile */}
                                    <button
                                        type="button"
                                        onClick={() => setShowMoreOptions((v) => !v)}
                                        className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs font-bold text-[var(--ink)] sm:hidden"
                                    >
                                        <span className="flex items-center gap-2">
                                            <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent)]" />
                                            Edit Text, Badge &amp; Caption
                                        </span>
                                        <span className="text-[var(--accent)]">{showMoreOptions ? "Hide" : "Edit"}</span>
                                    </button>

                                    <div className={`${showMoreOptions ? "block" : "hidden"} space-y-4 sm:block`}>
                                        <div className="grid gap-3 sm:grid-cols-3">
                                            <div>
                                                <label className="field-label">Hook</label>
                                                <input className="form-field py-2 text-sm" value={hookText} onChange={(e) => setHookText(e.target.value)} />
                                            </div>
                                            <div>
                                                <label className="field-label">Badge</label>
                                                <input className="form-field py-2 text-sm" value={offerBadge} onChange={(e) => setOfferBadge(e.target.value)} />
                                            </div>
                                            <div>
                                                <label className="field-label">End CTA</label>
                                                <input className="form-field py-2 text-sm" value={ctaText} onChange={(e) => setCtaText(e.target.value)} />
                                            </div>
                                        </div>

                                        <div>
                                            <div className="mb-1 flex items-center justify-between">
                                                <label className="field-label mb-0">Caption</label>
                                                <button
                                                    type="button"
                                                    disabled={writingAi}
                                                    onClick={writeCaptionWithAi}
                                                    className="inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-[var(--accent)]"
                                                >
                                                    {writingAi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                                                    AI Write
                                                </button>
                                            </div>
                                            <textarea rows={3} className="form-field text-sm" value={caption} onChange={(e) => setCaption(e.target.value)} />
                                        </div>
                                    </div>
                                </>
                            ) : (
                                <div className="space-y-3">
                                    <p className="rounded-2xl bg-[var(--accent-light)] p-3.5 text-xs font-bold text-[var(--accent)] sm:text-sm">
                                        Video ready! Review caption below and continue to publish.
                                    </p>
                                    <div>
                                        <div className="mb-1 flex items-center justify-between">
                                            <label className="field-label mb-0">Caption</label>
                                            <button
                                                type="button"
                                                disabled={writingAi}
                                                onClick={writeCaptionWithAi}
                                                className="inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-[var(--accent)]"
                                            >
                                                {writingAi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                                                AI Write
                                            </button>
                                        </div>
                                        <textarea rows={3} className="form-field text-sm" value={caption} onChange={(e) => setCaption(e.target.value)} />
                                    </div>
                                </div>
                            )}

                            {generating ? (
                                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
                                    <div className="flex items-center justify-between text-xs font-bold text-[var(--ink)] sm:text-sm">
                                        <span className="flex items-center gap-2">
                                            <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
                                            Generating Reel...
                                        </span>
                                        <span>{renderProgress}%</span>
                                    </div>
                                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--border)]">
                                        <div
                                            className="h-full rounded-full bg-[linear-gradient(90deg,#1b4fd8,#38bdf8)] transition-all duration-200"
                                            style={{ width: `${renderProgress}%` }}
                                        />
                                    </div>
                                </div>
                            ) : null}

                            {/* Sticky Bottom Action Bar on Mobile */}
                            <div className="sticky bottom-[4.75rem] z-20 flex items-center gap-2 rounded-2xl border border-blue-200 bg-[color:var(--white)]/95 p-2 shadow-xl backdrop-blur-xl sm:static sm:justify-between sm:border-0 sm:border-t sm:border-[var(--border)] sm:bg-transparent sm:p-0 sm:pt-4 sm:shadow-none">
                                <button type="button" disabled={generating} onClick={() => setStep(1)} className="btn-secondary btn-sm w-auto shrink-0 whitespace-nowrap rounded-full px-3.5 text-xs sm:px-4 sm:text-sm">
                                    <ArrowLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                                    Back
                                </button>
                                <button type="button" disabled={generating} onClick={handleGenerateAndContinue} className="btn-liquid min-w-0 flex-1 justify-center whitespace-nowrap px-4 py-2.5 text-xs sm:flex-none sm:px-5 sm:py-3 sm:text-sm">
                                    {generating ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <Sparkles className="h-4 w-4 shrink-0" />}
                                    <span className="truncate">
                                        {generating
                                            ? `Generating ${renderProgress}%`
                                            : sourceMode === "video"
                                                ? "Next: Publish"
                                                : "Generate Reel →"}
                                    </span>
                                </button>
                            </div>
                        </section>
                    </div>
                ) : null}

                {/* STEP 3: 1-Tap Publish Reel */}
                {step === 3 ? (
                    <div className="grid gap-4 lg:grid-cols-[320px_1fr] lg:gap-6">
                        <aside className="dashboard-panel mx-auto h-fit w-full p-3.5 sm:p-4 lg:max-w-[320px]">
                            <p className="mb-2 text-center text-[11px] font-extrabold uppercase tracking-[0.14em] text-[var(--accent)]">Final Reel Ready</p>
                            <div className="mx-auto aspect-[9/16] max-w-[200px] overflow-hidden rounded-[1.6rem] border border-[var(--border)] bg-slate-950 shadow-2xl sm:max-w-[260px] sm:rounded-[2rem] lg:max-w-none">
                                {finalVideoUrl ? (
                                    <video src={finalVideoUrl} controls playsInline className="h-full w-full object-cover" />
                                ) : null}
                            </div>
                            {finalVideoUrl ? (
                                <a
                                    href={finalVideoUrl}
                                    download="orva-reel.webm"
                                    className="btn-ghost btn-sm mt-2.5 w-full rounded-full"
                                >
                                    <Download className="h-3.5 w-3.5" />
                                    Download Video
                                </a>
                            ) : null}
                        </aside>

                        <section className="dashboard-panel p-4 sm:p-6">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h2 className="text-lg font-extrabold text-[var(--ink)] sm:text-xl">Publish Reel</h2>
                                <div className="flex gap-1.5">
                                    <span className={`dashboard-badge ${igConnected ? "badge-green" : "badge-warn"}`}>IG {igConnected ? "✓" : "!"}</span>
                                    <span className={`dashboard-badge ${fbConnected ? "badge-green" : "badge-warn"}`}>FB {fbConnected ? "✓" : "!"}</span>
                                </div>
                            </div>
                            {!igConnected || !fbConnected ? (
                                <Link href="/dashboard/connections" className="mt-1.5 inline-block text-xs font-bold text-[var(--accent)] underline">
                                    Connect Instagram or Facebook →
                                </Link>
                            ) : null}

                            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                                <button
                                    type="button"
                                    disabled={Boolean(publishing)}
                                    onClick={() => publishReel(["instagram", "facebook"])}
                                    className="btn-liquid w-full sm:col-span-2"
                                >
                                    {publishing === "instagram,facebook" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                                    Publish Reel (IG &amp; FB)
                                </button>
                                <button
                                    type="button"
                                    disabled={Boolean(publishing)}
                                    onClick={() => publishReel(["instagram"])}
                                    className="btn-secondary w-full rounded-full text-xs sm:text-sm"
                                >
                                    {publishing === "instagram" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                                    Instagram Only
                                </button>
                                <button
                                    type="button"
                                    disabled={Boolean(publishing)}
                                    onClick={() => publishReel(["facebook"])}
                                    className="btn-secondary w-full rounded-full text-xs sm:text-sm"
                                >
                                    {publishing === "facebook" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                                    Facebook Only
                                </button>
                            </div>

                            <div className="mt-3.5">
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

                            <div className="mt-4">
                                <label className="field-label">Caption</label>
                                <textarea rows={3} className="form-field text-sm" value={caption} onChange={(e) => setCaption(e.target.value)} />
                            </div>

                            {Object.keys(publishResults).length > 0 ? (
                                <div className="mt-4 grid gap-2">
                                    {Object.entries(publishResults).map(([channel, res]) => (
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
