"use client";

import { useEffect, useRef, useState } from "react";
import ReactCrop from "react-image-crop";
import { Check, Crop, Loader2, RotateCw, X } from "lucide-react";
import { getCroppedImg } from "../../app/lib/image/cropImage";

const ASPECT_PRESETS = [
    { id: "free", label: "Free", aspect: undefined },
    { id: "1:1", label: "1:1 Square", aspect: 1 },
    { id: "4:5", label: "4:5 Portrait", aspect: 4 / 5 },
    { id: "9:16", label: "9:16 Reel", aspect: 9 / 16 },
];

function computeInitialCrop(width, height, aspect) {
    if (!width || !height) return undefined;
    if (!aspect) {
        const w = Math.max(80, Math.round(width * 0.86));
        const h = Math.max(80, Math.round(height * 0.86));
        return {
            unit: "px",
            width: w,
            height: h,
            x: Math.max(0, Math.round((width - w) / 2)),
            y: Math.max(0, Math.round((height - h) / 2)),
        };
    }
    let w = Math.round(width * 0.88);
    let h = Math.round(w / aspect);
    if (h > height * 0.88) {
        h = Math.round(height * 0.88);
        w = Math.round(h * aspect);
    }
    return {
        unit: "px",
        width: Math.max(60, w),
        height: Math.max(60, h),
        x: Math.max(0, Math.round((width - w) / 2)),
        y: Math.max(0, Math.round((height - h) / 2)),
    };
}

function rotateDataUrl90(dataUrl) {
    return new Promise((resolve) => {
        const img = new window.Image();
        img.crossOrigin = "anonymous";
        img.onload = () => {
            try {
                const canvas = document.createElement("canvas");
                canvas.width = img.naturalHeight || img.height;
                canvas.height = img.naturalWidth || img.width;
                const ctx = canvas.getContext("2d");
                if (!ctx) return resolve(dataUrl);
                ctx.translate(canvas.width / 2, canvas.height / 2);
                ctx.rotate(Math.PI / 2);
                ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
                resolve(canvas.toDataURL("image/jpeg", 0.9));
            } catch {
                resolve(dataUrl);
            }
        };
        img.onerror = () => resolve(dataUrl);
        img.src = dataUrl;
    });
}

/**
 * Full-screen mobile-friendly Crop Modal that opens right when a user takes or picks a photo.
 * Supports multi-photo queues ("Photo 1 of 3"), aspect presets, 90° rotate, and 1-tap "Use Full Photo".
 */
export function MobilePhotoCropModal({
    imageUrl,
    fileName = "product.jpg",
    queuePosition = 1,
    queueTotal = 1,
    onConfirm,
    onSkip,
    onCancel,
}) {
    const imgRef = useRef(null);
    const [workingUrl, setWorkingUrl] = useState(imageUrl || "");
    const [presetId, setPresetId] = useState("free");
    const [crop, setCrop] = useState(undefined);
    const [completedCrop, setCompletedCrop] = useState(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        setWorkingUrl(imageUrl || "");
        setPresetId("free");
        setCrop(undefined);
        setCompletedCrop(null);
    }, [imageUrl]);

    const activePreset = ASPECT_PRESETS.find((p) => p.id === presetId) || ASPECT_PRESETS[0];

    const handleImageLoad = (event) => {
        imgRef.current = event.currentTarget;
        const initial = computeInitialCrop(
            event.currentTarget.clientWidth,
            event.currentTarget.clientHeight,
            activePreset.aspect
        );
        setCrop(initial);
        setCompletedCrop(initial);
    };

    const handleSelectPreset = (nextId) => {
        setPresetId(nextId);
        const nextPreset = ASPECT_PRESETS.find((p) => p.id === nextId) || ASPECT_PRESETS[0];
        if (imgRef.current) {
            const nextCrop = computeInitialCrop(
                imgRef.current.clientWidth,
                imgRef.current.clientHeight,
                nextPreset.aspect
            );
            setCrop(nextCrop);
            setCompletedCrop(nextCrop);
        }
    };

    const handleRotate = async () => {
        if (!workingUrl || busy) return;
        setBusy(true);
        try {
            const rotated = await rotateDataUrl90(workingUrl);
            setWorkingUrl(rotated);
            setCrop(undefined);
            setCompletedCrop(null);
        } finally {
            setBusy(false);
        }
    };

    const handleSaveCrop = async () => {
        if (!imgRef.current || !completedCrop?.width || !completedCrop?.height) {
            onConfirm?.(workingUrl, false);
            return;
        }
        setBusy(true);
        try {
            const { previewUrl } = await getCroppedImg(
                imgRef.current,
                completedCrop,
                `${String(fileName || "product").replace(/\.[^.]+$/, "")}-crop.jpg`
            );
            onConfirm?.(previewUrl || workingUrl, true);
        } catch {
            onConfirm?.(workingUrl, false);
        } finally {
            setBusy(false);
        }
    };

    if (!imageUrl) return null;

    return (
        <div
            className="fixed inset-0 z-[80] flex flex-col bg-slate-950/95 text-white backdrop-blur-md"
            role="dialog"
            aria-modal="true"
            aria-label="Crop product photo"
        >
            {/* Top Bar */}
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-6">
                <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm font-extrabold sm:text-base">
                        <Crop className="h-4 w-4 text-sky-400" />
                        Crop Photo
                        {queueTotal > 1 ? (
                            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-bold">
                                {queuePosition} of {queueTotal}
                            </span>
                        ) : null}
                    </p>
                    <p className="truncate text-xs text-white/65">
                        Drag corners to frame your product, or tap Use Full Photo.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={onCancel || onSkip}
                    disabled={busy}
                    className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
                    aria-label="Close cropper"
                >
                    <X className="h-5 w-5" />
                </button>
            </div>

            {/* Interactive Crop Canvas */}
            <div className="flex flex-1 items-center justify-center overflow-hidden p-3 sm:p-6">
                {workingUrl ? (
                    <ReactCrop
                        crop={crop}
                        aspect={activePreset.aspect}
                        onChange={(nextCrop) => setCrop(nextCrop)}
                        onComplete={(pixelCrop) => setCompletedCrop(pixelCrop)}
                        keepSelection
                        className="max-h-[60vh] max-w-full"
                    >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                            ref={imgRef}
                            src={workingUrl}
                            alt={fileName}
                            onLoad={handleImageLoad}
                            className="max-h-[60vh] max-w-full rounded-xl object-contain"
                        />
                    </ReactCrop>
                ) : null}
            </div>

            {/* Bottom Mobile-Friendly Controls */}
            <div className="border-t border-white/10 bg-slate-900/95 px-4 pb-6 pt-3 sm:px-6">
                {/* Aspect Presets + Rotate */}
                <div className="mb-3.5 flex flex-wrap items-center justify-center gap-2">
                    {ASPECT_PRESETS.map((preset) => {
                        const active = preset.id === presetId;
                        return (
                            <button
                                key={preset.id}
                                type="button"
                                disabled={busy}
                                onClick={() => handleSelectPreset(preset.id)}
                                className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                                    active
                                        ? "bg-blue-500 text-white shadow-md"
                                        : "bg-white/10 text-white/80 hover:bg-white/20"
                                }`}
                            >
                                {preset.label}
                            </button>
                        );
                    })}
                    <button
                        type="button"
                        disabled={busy}
                        onClick={handleRotate}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-bold text-white/90 transition hover:bg-white/20"
                    >
                        <RotateCw className="h-3.5 w-3.5" />
                        Rotate
                    </button>
                </div>

                {/* Primary & Secondary Action Buttons */}
                <div className="mx-auto grid max-w-lg grid-cols-2 gap-3">
                    <button
                        type="button"
                        disabled={busy}
                        onClick={() => (onSkip ? onSkip(workingUrl) : onConfirm?.(workingUrl, false))}
                        className="flex min-h-[48px] cursor-pointer items-center justify-center rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-sm font-bold text-white transition hover:bg-white/20"
                    >
                        Use Full Photo
                    </button>
                    <button
                        type="button"
                        disabled={busy}
                        onClick={handleSaveCrop}
                        className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[linear-gradient(135deg,#2563eb,#3b82f6)] px-4 py-3 text-sm font-extrabold text-white shadow-lg shadow-blue-600/30 transition hover:brightness-110"
                    >
                        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                        {queuePosition < queueTotal ? "Save Crop & Next" : "Save & Use Photo"}
                    </button>
                </div>
            </div>
        </div>
    );
}
