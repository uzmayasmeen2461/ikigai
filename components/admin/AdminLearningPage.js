"use client";

import { useCallback, useEffect, useState } from "react";
import {
    BookOpenCheck,
    ExternalLink,
    FileText,
    Link2,
    Loader2,
    Trash2,
    Upload,
} from "lucide-react";
import { getAuthToken } from "../../app/lib/supabase";
import { AuthGate } from "../AuthGate";
import { DashboardShell } from "../DashboardShell";
import { EmptyState, FeedbackMessage, SectionHeading, StatCard } from "../DashboardUI";

const categoryOptions = [
    { value: "general", label: "General Onboarding" },
    { value: "whatsapp", label: "WhatsApp Catalog" },
    { value: "social", label: "Instagram & Facebook" },
    { value: "listing", label: "Product Listing" },
    { value: "website", label: "Website & Store" },
    { value: "restaurant", label: "Restaurant Setup" },
];

function isVideoMaterial(item = {}) {
    return item.file_type === "video" || /\.(mp4|webm|mov)(\?|$)/i.test(String(item.link || ""));
}

function isPdfMaterial(item = {}) {
    return item.file_type === "pdf" || String(item.link || "").toLowerCase().includes(".pdf");
}

export function AdminLearningPage() {
    const [trainings, setTrainings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [title, setTitle] = useState("");
    const [category, setCategory] = useState("whatsapp");
    const [description, setDescription] = useState("");
    const [link, setLink] = useState("");
    const [pdfFile, setPdfFile] = useState(null);
    const [uploading, setUploading] = useState(false);
    const [deletingId, setDeletingId] = useState("");
    const [message, setMessage] = useState({ type: "", text: "" });

    const load = useCallback(async () => {
        setLoading(true);
        const response = await fetch("/api/trainings", { cache: "no-store" });
        const result = await response.json().catch(() => ({}));
        setLoading(false);
        if (!response.ok) {
            setMessage({ type: "error", text: result.error || "Could not load learning materials." });
            return;
        }
        setTrainings(result.trainings || []);
    }, []);

    useEffect(() => {
        queueMicrotask(load);
    }, [load]);

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (!pdfFile && !link.trim()) {
            setMessage({ type: "error", text: "Upload a PDF file or enter a resource link." });
            return;
        }

        setUploading(true);
        setMessage({ type: "", text: "" });

        try {
            const token = await getAuthToken();
            const formData = new FormData();
            formData.append("title", title.trim());
            formData.append("category", category);
            formData.append("description", description.trim());
            if (pdfFile) {
                formData.append("file", pdfFile);
            } else {
                formData.append("link", link.trim());
            }

            const response = await fetch("/api/trainings", {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` },
                body: formData,
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) {
                setMessage({ type: "error", text: result.error || "Could not upload learning material." });
                return;
            }

            setTitle("");
            setDescription("");
            setLink("");
            setPdfFile(null);
            setMessage({ type: "success", text: result.message || "Learning material uploaded." });
            await load();
        } finally {
            setUploading(false);
        }
    };

    const removeMaterial = async (id) => {
        setDeletingId(id);
        setMessage({ type: "", text: "" });
        try {
            const token = await getAuthToken();
            const response = await fetch(`/api/trainings?id=${encodeURIComponent(id)}`, {
                method: "DELETE",
                headers: { Authorization: `Bearer ${token}` },
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) {
                setMessage({ type: "error", text: result.error || "Could not remove material." });
                return;
            }
            setMessage({ type: "success", text: "Learning material removed." });
            await load();
        } finally {
            setDeletingId("");
        }
    };

    const pdfCount = trainings.filter(isPdfMaterial).length;

    return (
        <AuthGate allowedRoles="admin">
            <DashboardShell
                role="admin"
                eyebrow="Worker Training"
                title="Learning Materials & PDFs"
                description="Upload PDFs, playbooks, and training links. Every uploaded guide appears instantly in the Worker Learning Hub."
            >
                <FeedbackMessage type={message.type} className="mb-5">{message.text}</FeedbackMessage>

                <section className="mb-6 grid gap-4 sm:grid-cols-3">
                    <StatCard label="Total Guides" value={trainings.length} icon={BookOpenCheck} accent="bg-blue-500" />
                    <StatCard label="Uploaded PDFs" value={pdfCount} icon={FileText} accent="bg-emerald-500" />
                    <StatCard label="External Links" value={trainings.length - pdfCount} icon={Link2} accent="bg-indigo-500" />
                </section>

                <div className="grid gap-6 lg:grid-cols-[420px_1fr]">
                    <section className="dashboard-panel h-fit p-5 sm:p-6">
                        <SectionHeading
                            icon={Upload}
                            title="Upload PDF or Guide"
                            description="Choose a PDF from your device (up to 25 MB) or paste a guide link."
                        />
                        <form onSubmit={handleSubmit} className="grid gap-4">
                            <div>
                                <label className="field-label">Material Title</label>
                                <input
                                    className="form-field"
                                    value={title}
                                    onChange={(event) => setTitle(event.target.value)}
                                    placeholder="e.g. WhatsApp Catalog Setup Guide"
                                    required={!pdfFile}
                                />
                            </div>
                            <div>
                                <label className="field-label">Category</label>
                                <select
                                    className="form-field"
                                    value={category}
                                    onChange={(event) => setCategory(event.target.value)}
                                >
                                    {categoryOptions.map((item) => (
                                        <option key={item.value} value={item.value}>{item.label}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="field-label">Short Description (Optional)</label>
                                <textarea
                                    className="form-field min-h-20"
                                    value={description}
                                    onChange={(event) => setDescription(event.target.value)}
                                    placeholder="What will workers learn from this PDF?"
                                />
                            </div>

                            <div>
                                <label className="field-label">Upload PDF File</label>
                                <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--surface)] px-4 py-6 text-center transition hover:border-[var(--accent)] hover:bg-[var(--accent-light)]">
                                    <FileText className="h-8 w-8 text-[var(--accent)]" />
                                    <span className="mt-2 text-sm font-bold text-[var(--ink)]">
                                        {pdfFile ? pdfFile.name : "Tap to choose PDF file"}
                                    </span>
                                    <span className="mt-1 text-xs text-[var(--mid)]">
                                        {pdfFile
                                            ? `${(pdfFile.size / (1024 * 1024)).toFixed(2)} MB · Ready to upload`
                                            : "PDF up to 25 MB"}
                                    </span>
                                    <input
                                        type="file"
                                        accept="application/pdf,.pdf"
                                        className="sr-only"
                                        onChange={(event) => {
                                            const picked = event.target.files?.[0] || null;
                                            setPdfFile(picked);
                                            if (picked && !title.trim()) {
                                                setTitle(picked.name.replace(/\.pdf$/i, "").replace(/[-_]+/g, " "));
                                            }
                                        }}
                                    />
                                </label>
                                {pdfFile ? (
                                    <button
                                        type="button"
                                        onClick={() => setPdfFile(null)}
                                        className="mt-2 text-xs font-semibold text-[var(--danger)] hover:underline"
                                    >
                                        Clear selected PDF
                                    </button>
                                ) : null}
                            </div>

                            {!pdfFile ? (
                                <div>
                                    <label className="field-label">Or Resource Link (Optional)</label>
                                    <input
                                        type="url"
                                        className="form-field"
                                        value={link}
                                        onChange={(event) => setLink(event.target.value)}
                                        placeholder="https://..."
                                    />
                                </div>
                            ) : null}

                            <button type="submit" disabled={uploading} className="btn-liquid w-full">
                                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                                {uploading ? "Uploading..." : "Publish to Worker Learning Hub"}
                            </button>
                        </form>
                    </section>

                    <section className="dashboard-panel p-5 sm:p-6">
                        <SectionHeading
                            icon={BookOpenCheck}
                            title="Published Learning Library"
                            description="Visible immediately to all ORVA workers in their Learning Hub."
                        />
                        {loading ? (
                            <div className="flex items-center gap-2 py-12 text-sm text-[var(--mid)]">
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Loading library...
                            </div>
                        ) : !trainings.length ? (
                            <EmptyState
                                icon={FileText}
                                title="No learning materials yet"
                                description="Upload your first PDF guide on the left so workers can view and download it."
                            />
                        ) : (
                            <div className="grid gap-3.5">
                                {trainings.map((item) => {
                                    const pdf = isPdfMaterial(item);
                                    const video = isVideoMaterial(item);
                                    return (
                                        <article
                                            key={item.id}
                                            className="interactive-tile flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--white)] p-4 sm:flex-row sm:items-center sm:justify-between"
                                        >
                                            <div className="flex min-w-0 items-start gap-3.5">
                                                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${video ? "bg-violet-50 text-violet-600" : pdf ? "bg-red-50 text-red-600" : "bg-[var(--accent-light)] text-[var(--accent)]"}`}>
                                                    {pdf || video ? <FileText className="h-5 w-5" /> : <Link2 className="h-5 w-5" />}
                                                </span>
                                                <div className="min-w-0">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="dashboard-badge badge-blue capitalize">{item.category || "general"}</span>
                                                        <span className={`dashboard-badge ${video ? "badge-purple" : pdf ? "badge-green" : "badge-gray"}`}>
                                                            {video ? "Animated Video" : pdf ? "PDF Guide" : "Web Link"}
                                                        </span>
                                                        {item.official ? <span className="dashboard-badge badge-gray">ORVA Official</span> : null}
                                                    </div>
                                                    <h3 className="mt-1.5 truncate text-base font-bold text-[var(--ink)]">{item.title}</h3>
                                                    {item.description ? (
                                                        <p className="mt-1 text-xs leading-5 text-[var(--mid)]">{item.description}</p>
                                                    ) : null}
                                                </div>
                                            </div>
                                            <div className="flex shrink-0 flex-wrap gap-2">
                                                <a
                                                    href={item.link}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="btn-secondary btn-sm rounded-full"
                                                >
                                                    <ExternalLink className="h-3.5 w-3.5" />
                                                    Open
                                                </a>
                                                {!item.official ? (
                                                    <button
                                                        type="button"
                                                        disabled={deletingId === item.id}
                                                        onClick={() => removeMaterial(item.id)}
                                                        className="btn-ghost btn-sm rounded-full text-[var(--danger)]"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                        {deletingId === item.id ? "Removing..." : "Delete"}
                                                    </button>
                                                ) : null}
                                            </div>
                                        </article>
                                    );
                                })}
                            </div>
                        )}
                    </section>
                </div>
            </DashboardShell>
        </AuthGate>
    );
}
