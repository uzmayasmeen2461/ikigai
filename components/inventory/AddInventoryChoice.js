"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
    ArrowRight,
    Camera,
    CheckCircle2,
    Crop,
    ImagePlus,
    Loader2,
    Megaphone,
    Package,
    Send,
    Sparkles,
    Trash2,
    Upload,
} from "lucide-react";
import {
    cleanText,
    generateProductCode,
    normalizeInventoryStatus,
    toInteger,
} from "../../app/lib/inventory";
import { getAuthToken } from "../../app/lib/supabase";
import {
    compressImageFileToDataUrl,
    isAnyImageFile,
    uploadImageDataUrlDirect,
} from "../../app/lib/uploadMediaClient";
import { AuthGate } from "../AuthGate";
import { DashboardShell } from "../DashboardShell";
import { FeedbackMessage } from "../DashboardUI";
import { MobilePhotoCropModal } from "./MobilePhotoCropModal";

function fallbackProductName(fileName = "", index = 1) {
    const cleaned = String(fileName || "")
        .replace(/\.[^.]+$/, "")
        .replace(/[-_]+/g, " ")
        .replace(/[^a-z0-9 ]/gi, " ")
        .replace(/\s+/g, " ")
        .trim();
    if (!cleaned || cleaned.length > 42 || /^(img|pxl|dsc|photo|image|whatsapp|screenshot)\s*\d*$/i.test(cleaned)) {
        return `Product ${String(index).padStart(2, "0")}`;
    }
    return cleaned.replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function AddInventoryChoice() {
    const router = useRouter();
    const [photos, setPhotos] = useState([]);
    const [cropQueue, setCropQueue] = useState([]);
    const [cropTotal, setCropTotal] = useState(0);
    const [editingCropId, setEditingCropId] = useState("");
    const [uploading, setUploading] = useState(false);
    const [uploadStep, setUploadStep] = useState("");
    const [message, setMessage] = useState({ type: "", text: "" });

    const activeCropItem = editingCropId
        ? photos.find((p) => p.id === editingCropId) || null
        : cropQueue[0] || null;

    const handleSelectFiles = async (event) => {
        const rawFiles = Array.from(event.target.files || []);
        event.target.value = "";
        const imageFiles = rawFiles.filter(isAnyImageFile).slice(0, 20);
        if (!imageFiles.length) {
            if (rawFiles.length) {
                setMessage({ type: "warning", text: "Please choose or snap a photo (JPG, PNG, WebP, or HEIC)." });
            }
            return;
        }

        setMessage({ type: "", text: "" });
        const prepared = [];
        for (let i = 0; i < imageFiles.length; i += 1) {
            const file = imageFiles[i];
            const dataUrl = await compressImageFileToDataUrl(file, { maxDim: 1600, quality: 0.88 });
            prepared.push({
                id: `quick-${Date.now()}-${i}-${Math.random().toString(16).slice(2, 6)}`,
                name: file.name || `photo-${i + 1}.jpg`,
                url: dataUrl,
                originalUrl: dataUrl,
                title: "",
                price: "",
                cropped: false,
            });
        }

        // Immediately open the cropper for each newly selected photo
        setEditingCropId("");
        setCropQueue(prepared);
        setCropTotal(prepared.length);
    };

    const finishQueueCrop = (finalUrl, wasCropped) => {
        if (editingCropId) {
            setPhotos((current) =>
                current.map((item) =>
                    item.id === editingCropId
                        ? { ...item, url: finalUrl, cropped: wasCropped || item.cropped }
                        : item
                )
            );
            setEditingCropId("");
            return;
        }

        const [currentItem, ...rest] = cropQueue;
        if (!currentItem) return;
        setPhotos((prev) => [
            ...prev,
            { ...currentItem, url: finalUrl, cropped: wasCropped },
        ]);
        setCropQueue(rest);
        if (!rest.length) {
            setCropTotal(0);
            setMessage({
                type: "success",
                text: "Photo ready! Enter the price below and tap Upload Products.",
            });
        }
    };

    const cancelCropQueue = () => {
        if (editingCropId) {
            setEditingCropId("");
            return;
        }
        // Keep any remaining uncropped items as full photos instead of losing user selection
        if (cropQueue.length) {
            setPhotos((prev) => [...prev, ...cropQueue]);
        }
        setCropQueue([]);
        setCropTotal(0);
    };

    const updatePhoto = (id, patch) => {
        setPhotos((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
    };

    const removePhoto = (id) => {
        setPhotos((current) => current.filter((item) => item.id !== id));
    };

    const handleUploadProducts = async () => {
        if (!photos.length) {
            setMessage({ type: "error", text: "Take a photo or pick from your gallery first." });
            return;
        }
        const missingPrice = photos.some((p) => !(Number(p.price) > 0));
        if (missingPrice) {
            setMessage({ type: "error", text: "Enter a price (₹) for each product photo before uploading." });
            return;
        }

        setUploading(true);
        setMessage({ type: "", text: "" });
        try {
            const token = await getAuthToken();

            setUploadStep("Uploading photos...");
            const uploadedUrls = await Promise.all(
                photos.map((photo, index) =>
                    uploadImageDataUrlDirect(photo.url, {
                        label: photo.title || photo.name || `product-${index + 1}`,
                        token,
                    })
                )
            );

            setUploadStep("AI is writing product titles & details...");
            const analyses = await Promise.all(
                photos.map(async (photo, index) => {
                    if (photo.title.trim()) {
                        return { title: photo.title.trim(), category: "Product", description: "" };
                    }
                    try {
                        const res = await fetch("/api/product-studio/analyze-photo", {
                            method: "POST",
                            headers: {
                                "Content-Type": "application/json",
                                Authorization: `Bearer ${token}`,
                            },
                            body: JSON.stringify({
                                image_url: photo.url,
                                price: photo.price,
                                index: index + 1,
                            }),
                        });
                        const data = await res.json().catch(() => ({}));
                        if (res.ok && data?.title) return data;
                    } catch {
                        // Fall through to clean fallback
                    }
                    return {
                        title: fallbackProductName(photo.name, index + 1),
                        category: "Photo upload",
                        description: "",
                    };
                })
            );

            setUploadStep("Saving to your AI Inventory...");
            const productsPayload = photos.map((photo, index) => {
                const ai = analyses[index] || {};
                const finalTitle = cleanText(photo.title) || cleanText(ai.title) || fallbackProductName(photo.name, index + 1);
                const stock = 1;
                return {
                    product_name: finalTitle,
                    product_code: generateProductCode(finalTitle, index + 1),
                    category: cleanText(ai.category) || "Photo upload",
                    price: Math.max(0, toInteger(photo.price, 0)),
                    stock,
                    status: normalizeInventoryStatus(stock),
                    notes: cleanText(ai.description) || "",
                    image_url: uploadedUrls[index] || photo.url,
                    cleaned_image_url: "",
                    is_featured: true,
                };
            });

            const saveRes = await fetch("/api/inventory", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ products: productsPayload }),
            });
            const saveData = await saveRes.json().catch(() => ({}));
            if (!saveRes.ok) {
                throw new Error(saveData?.error || "Could not save products. Please try again.");
            }

            setPhotos([]);
            setMessage({
                type: "success",
                text: `${productsPayload.length} product${productsPayload.length === 1 ? "" : "s"} uploaded to your AI Inventory!`,
            });
            router.push("/dashboard/products");
        } catch (err) {
            setMessage({ type: "error", text: err?.message || "Could not upload products." });
        } finally {
            setUploading(false);
            setUploadStep("");
        }
    };

    const queuePosition = editingCropId ? 1 : Math.max(1, cropTotal - cropQueue.length + 1);
    const queueTotalCount = editingCropId ? 1 : Math.max(1, cropTotal);

    return (
        <AuthGate allowedRoles="client">
            <DashboardShell
                role="client"
                eyebrow="Add Products"
                title="Add Products"
                description="Snap or pick product photos from your phone, crop in seconds, set the price, and save straight to AI Inventory."
            >
                <FeedbackMessage type={message.type} className="mb-4">{message.text}</FeedbackMessage>

                {/* Top Quick Action Buttons */}
                <section className="dashboard-panel relative mb-4 overflow-hidden p-3.5 sm:mb-6 sm:p-6">
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-blue-500/10 blur-3xl"
                    />
                    <div className="relative flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                        <div>
                            <h2 className="text-base font-extrabold tracking-[-0.02em] text-[var(--ink)] sm:text-2xl">
                                Quick Actions
                            </h2>
                        </div>
                        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:gap-2.5">
                            <Link href="/dashboard/upload-inventory/photos" className="btn-liquid col-span-2 justify-center py-2.5 text-xs sm:col-span-1 sm:text-sm">
                                <Camera className="h-4 w-4" />
                                Upload Photos
                                <ArrowRight className="h-4 w-4" />
                            </Link>
                            <Link href="/dashboard/products" className="btn-secondary justify-center rounded-full px-3 py-2 text-xs sm:px-4 sm:text-sm">
                                <Package className="h-3.5 w-3.5 shrink-0" />
                                AI Inventory
                            </Link>
                            <Link href="/dashboard/connections" className="btn-secondary justify-center rounded-full px-3 py-2 text-xs sm:px-4 sm:text-sm">
                                <Send className="h-3.5 w-3.5 shrink-0" />
                                Connect IG &amp; FB
                            </Link>
                        </div>
                    </div>
                </section>

                {/* Direct 1-Tap Mobile Camera & Gallery Upload Workspace */}
                <section className="dashboard-panel mb-6 p-5 sm:p-6">
                    <div className="mb-4">
                        <h2 className="text-lg font-extrabold text-[var(--ink)] sm:text-xl">
                            Quick Upload Product Photos
                        </h2>
                        <p className="mt-1 text-sm text-[var(--mid)]">
                            Snap a photo or pick from your gallery — crop right away, add the price, and upload in one tap.
                        </p>
                    </div>

                    {/* Two large thumb-friendly upload triggers */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <label className="group flex min-h-[124px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[var(--accent)] bg-[var(--accent-light)] px-5 py-6 text-center transition hover:-translate-y-0.5 hover:bg-white hover:shadow-lg hover:shadow-blue-600/10 active:scale-[0.99]">
                            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,#1b4fd8,#3b72f6)] text-white shadow-md">
                                <Camera className="h-6 w-6" />
                            </span>
                            <span className="mt-3 text-base font-extrabold text-[var(--ink)]">
                                Take Photo with Camera
                            </span>
                            <span className="mt-0.5 text-xs font-medium text-[var(--mid)]">
                                Opens your phone camera &amp; lets you crop instantly
                            </span>
                            <input
                                type="file"
                                accept="image/*"
                                capture="environment"
                                className="hidden"
                                onChange={handleSelectFiles}
                            />
                        </label>

                        <label className="group flex min-h-[124px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-[var(--surface)] px-5 py-6 text-center transition hover:-translate-y-0.5 hover:border-[var(--accent)] hover:bg-white hover:shadow-lg active:scale-[0.99]">
                            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-md">
                                <ImagePlus className="h-6 w-6" />
                            </span>
                            <span className="mt-3 text-base font-extrabold text-[var(--ink)]">
                                Choose from Gallery
                            </span>
                            <span className="mt-0.5 text-xs font-medium text-[var(--mid)]">
                                Pick 1 or multiple photos &amp; crop each cleanly
                            </span>
                            <input
                                type="file"
                                accept="image/*,.heic,.heif"
                                multiple
                                className="hidden"
                                onChange={handleSelectFiles}
                            />
                        </label>
                    </div>

                    {/* Selected & Cropped Product Cards */}
                    {photos.length > 0 ? (
                        <div className="mt-6">
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                <p className="text-sm font-extrabold text-[var(--ink)]">
                                    Ready to Upload ({photos.length} {photos.length === 1 ? "product" : "products"})
                                </p>
                                <span className="text-xs font-semibold text-[var(--mid)]">
                                    AI auto-fills product name &amp; description if left blank
                                </span>
                            </div>

                            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                {photos.map((photo, index) => {
                                    const hasPrice = Number(photo.price) > 0;
                                    return (
                                        <div
                                            key={photo.id}
                                            className="flex flex-col rounded-2xl border border-[var(--border)] bg-white p-3.5 shadow-sm"
                                        >
                                            <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-[var(--surface)]">
                                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                                <img
                                                    src={photo.url}
                                                    alt={photo.title || `Product ${index + 1}`}
                                                    className="h-full w-full object-contain"
                                                />
                                                {photo.cropped ? (
                                                    <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow">
                                                        <CheckCircle2 className="h-3 w-3" />
                                                        Cropped
                                                    </span>
                                                ) : null}
                                                <div className="absolute bottom-2.5 right-2.5 flex gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => setEditingCropId(photo.id)}
                                                        className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-slate-900/85 px-3 py-1.5 text-xs font-bold text-white shadow backdrop-blur transition hover:bg-slate-900"
                                                    >
                                                        <Crop className="h-3.5 w-3.5" />
                                                        Crop
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => removePhoto(photo.id)}
                                                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-red-600/90 text-white shadow transition hover:bg-red-700"
                                                        aria-label="Remove photo"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            </div>

                                            <div className="mt-3 grid gap-2.5">
                                                <label className="block">
                                                    <span className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-[var(--muted)]">
                                                        Price (₹) *
                                                    </span>
                                                    <input
                                                        type="text"
                                                        inputMode="numeric"
                                                        value={photo.price}
                                                        onChange={(e) =>
                                                            updatePhoto(photo.id, {
                                                                price: e.target.value.replace(/[^\d]/g, ""),
                                                            })
                                                        }
                                                        placeholder="e.g. 999"
                                                        className={`form-field mt-1 py-2 text-base font-bold ${
                                                            !hasPrice ? "border-amber-300 focus:border-blue-500" : "border-emerald-300"
                                                        }`}
                                                    />
                                                </label>

                                                <label className="block">
                                                    <span className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-[var(--muted)]">
                                                        Product Name (Optional — AI auto-fills)
                                                    </span>
                                                    <input
                                                        type="text"
                                                        value={photo.title}
                                                        onChange={(e) => updatePhoto(photo.id, { title: e.target.value })}
                                                        placeholder="Leave blank for AI to name it"
                                                        className="form-field mt-1 py-2 text-sm"
                                                    />
                                                </label>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                                <button
                                    type="button"
                                    disabled={uploading}
                                    onClick={handleUploadProducts}
                                    className="btn-liquid w-full justify-center py-3.5 text-base sm:w-auto sm:px-8"
                                >
                                    {uploading ? (
                                        <>
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                            {uploadStep || "Uploading..."}
                                        </>
                                    ) : (
                                        <>
                                            <Sparkles className="h-4 w-4" />
                                            Upload {photos.length} {photos.length === 1 ? "Product" : "Products"} to AI Inventory
                                        </>
                                    )}
                                </button>
                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--mid)]">
                                    <Upload className="h-3.5 w-3.5 text-[var(--accent)]" />
                                    Saved directly to your AI Inventory &amp; ready for posts
                                </span>
                            </div>
                        </div>
                    ) : null}
                </section>

                {/* Compact secondary link for Marketing Content dumps */}
                <section className="dashboard-panel flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-3.5">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-light)] text-[var(--accent)]">
                            <Megaphone className="h-5 w-5" />
                        </span>
                        <div>
                            <h3 className="text-base font-bold text-[var(--ink)]">
                                Already have marketing posters, videos, or reels?
                            </h3>
                            <p className="mt-0.5 text-sm text-[var(--mid)]">
                                Dump your ready-made photos &amp; videos and ORVA will write captions and schedule your campaign.
                            </p>
                        </div>
                    </div>
                    <Link href="/dashboard/upload-inventory/content" className="btn-secondary shrink-0 rounded-full">
                        Upload Marketing Content
                        <ArrowRight className="h-4 w-4" />
                    </Link>
                </section>

                {/* Instant Crop-on-Select Modal */}
                {activeCropItem ? (
                    <MobilePhotoCropModal
                        imageUrl={activeCropItem.url}
                        fileName={activeCropItem.name}
                        queuePosition={queuePosition}
                        queueTotal={queueTotalCount}
                        onConfirm={finishQueueCrop}
                        onSkip={(url) => finishQueueCrop(url, false)}
                        onCancel={cancelCropQueue}
                    />
                ) : null}
            </DashboardShell>
        </AuthGate>
    );
}
