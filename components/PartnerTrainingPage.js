"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
    BookOpenCheck,
    CheckCircle2,
    Download,
    ExternalLink,
    Eye,
    FileText,
    Film,
    Filter,
    Play,
    PlayCircle,
    Search,
    X,
} from "lucide-react";
import { AuthGate } from "./AuthGate";
import { DashboardShell } from "./DashboardShell";
import {
    EmptyState,
    ErrorState,
    FilterTabs,
    SectionHeading,
    StatCard,
} from "./DashboardUI";

const trainingFilters = [
    { value: "all", label: "All" },
    { value: "videos", label: "Animated Videos" },
    { value: "pdfs", label: "PDF Guides" },
    { value: "social", label: "IG & FB Setup" },
    { value: "general", label: "ORVA Connect" },
    { value: "listing", label: "Export & Listing" },
    { value: "whatsapp", label: "WhatsApp" },
];

const COMPLETED_STORAGE_KEY = "orva-worker-completed-trainings";

function isVideoItem(item = {}) {
    return item.file_type === "video" || /\.(mp4|webm|mov)(\?|$)/i.test(String(item.link || ""));
}

function isPdfItem(item = {}) {
    return item.file_type === "pdf" || String(item.link || "").toLowerCase().includes(".pdf");
}

function TrainingSkeleton() {
    return (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {[1, 2, 3].map((item) => (
                <div key={item} className="dashboard-card p-6">
                    <div className="h-11 w-11 animate-pulse rounded-2xl bg-[var(--surface)]" />
                    <div className="mt-5 h-4 w-24 animate-pulse rounded-full bg-[var(--surface)]" />
                    <div className="mt-4 h-6 w-3/4 animate-pulse rounded-full bg-[var(--surface)]" />
                    <div className="mt-3 space-y-2">
                        <div className="h-3 w-full animate-pulse rounded-full bg-[var(--surface)]" />
                        <div className="h-3 w-5/6 animate-pulse rounded-full bg-[var(--surface)]" />
                    </div>
                    <div className="mt-6 h-11 animate-pulse rounded-full bg-[var(--surface)]" />
                </div>
            ))}
        </div>
    );
}

export function PartnerTrainingPage() {
    const [trainings, setTrainings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [trainingFilter, setTrainingFilter] = useState("all");
    const [query, setQuery] = useState("");
    const [previewItem, setPreviewItem] = useState(null);
    const [completedIds, setCompletedIds] = useState([]);

    useEffect(() => {
        try {
            const raw = window.localStorage.getItem(COMPLETED_STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) setCompletedIds(parsed);
            }
        } catch {}
    }, []);

    const toggleCompleted = (id) => {
        setCompletedIds((current) => {
            const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
            try {
                window.localStorage.setItem(COMPLETED_STORAGE_KEY, JSON.stringify(next));
            } catch {}
            return next;
        });
    };

    const fetchTrainings = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const response = await fetch("/api/trainings", { cache: "no-store" });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) {
                setTrainings([]);
                setError(result.error || "Could not load learning materials.");
                return;
            }
            setTrainings(result.trainings || []);
        } catch {
            setError("Could not reach learning library. Please retry.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        queueMicrotask(fetchTrainings);
    }, [fetchTrainings]);

    const filteredTrainings = useMemo(() => {
        const q = query.trim().toLowerCase();
        return trainings.filter((training) => {
            const category = (training.category || "general").toLowerCase();
            if (trainingFilter === "videos" && !isVideoItem(training)) return false;
            if (trainingFilter === "pdfs" && !isPdfItem(training)) return false;
            if (!["all", "videos", "pdfs"].includes(trainingFilter)) {
                if (trainingFilter === "social") {
                    if (!["social", "instagram", "facebook"].includes(category)) return false;
                } else if (category !== trainingFilter) {
                    return false;
                }
            }
            if (!q) return true;
            return `${training.title || ""} ${training.description || ""} ${category}`.toLowerCase().includes(q);
        });
    }, [query, trainingFilter, trainings]);

    const videoCount = useMemo(() => trainings.filter(isVideoItem).length, [trainings]);
    const pdfCount = useMemo(() => trainings.filter(isPdfItem).length, [trainings]);
    const completedCount = useMemo(
        () => trainings.filter((t) => completedIds.includes(t.id)).length,
        [completedIds, trainings]
    );

    return (
        <AuthGate allowedRoles="partner">
            <DashboardShell
                role="partner"
                eyebrow="Learning Hub"
                title="Worker Learning Materials"
                description="Watch animated step-by-step videos and read illustrated PDF playbooks for Instagram, Facebook, and ORVA setup."
            >
                <section className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <StatCard label="Total Materials" value={trainings.length} icon={BookOpenCheck} accent="bg-blue-500" />
                    <StatCard label="Animated Videos" value={videoCount} icon={Film} accent="bg-violet-500" />
                    <StatCard label="PDF Playbooks" value={pdfCount} icon={FileText} accent="bg-indigo-500" />
                    <StatCard label="Completed by You" value={`${completedCount}/${trainings.length}`} icon={CheckCircle2} accent="bg-emerald-500" />
                </section>

                <section className="dashboard-panel p-5 sm:p-6">
                    <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                        <SectionHeading
                            icon={BookOpenCheck}
                            title="Animated Videos & PDF Library"
                            description="Start with the animated video walkthroughs, then download the illustrated PDFs to keep on your phone."
                            className="mb-0"
                        />
                        <div className="relative w-full lg:max-w-xs">
                            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
                            <input
                                type="search"
                                className="form-field rounded-full pl-10"
                                value={query}
                                onChange={(event) => setQuery(event.target.value)}
                                placeholder="Search videos and PDFs..."
                            />
                        </div>
                    </div>

                    <div className="mb-6">
                        <FilterTabs
                            filters={trainingFilters}
                            value={trainingFilter}
                            onChange={setTrainingFilter}
                        />
                    </div>

                    {loading ? (
                        <TrainingSkeleton />
                    ) : error ? (
                        <ErrorState
                            title="Could not load learning materials"
                            message={error}
                            onRetry={fetchTrainings}
                        />
                    ) : trainings.length === 0 ? (
                        <EmptyState
                            icon={FileText}
                            title="Learning materials will appear here"
                            description="ORVA Admin will upload PDF training guides and videos here."
                        />
                    ) : filteredTrainings.length === 0 ? (
                        <EmptyState
                            icon={Filter}
                            title="No guides match this filter"
                            description="Try switching to All or clearing your search."
                        />
                    ) : (
                        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                            {filteredTrainings.map((training) => {
                                const video = isVideoItem(training);
                                const pdf = isPdfItem(training);
                                const done = completedIds.includes(training.id);
                                return (
                                    <article
                                        key={training.id}
                                        className="dashboard-card dashboard-card-hover group relative flex flex-col justify-between overflow-hidden p-5"
                                    >
                                        <div className={`absolute inset-x-0 top-0 h-1 ${done ? "bg-emerald-500" : video ? "bg-gradient-to-r from-violet-600 via-blue-500 to-sky-400" : "bg-gradient-to-r from-[#1b4fd8] via-[#38bdf8] to-transparent"}`} />
                                        <div>
                                            <div className="flex items-start justify-between gap-3">
                                                <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-sm ${video ? "bg-violet-50 text-violet-600" : pdf ? "bg-red-50 text-red-600" : "bg-[var(--accent-light)] text-[var(--accent)]"}`}>
                                                    {video ? <Film className="h-6 w-6" /> : pdf ? <FileText className="h-6 w-6" /> : <PlayCircle className="h-6 w-6" />}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => toggleCompleted(training.id)}
                                                    className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-xs font-bold transition ${
                                                        done
                                                            ? "bg-[var(--success-bg)] text-[var(--success)]"
                                                            : "border border-[var(--border)] bg-[var(--surface)] text-[var(--mid)] hover:text-[var(--ink)]"
                                                    }`}
                                                >
                                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                                    {done ? "Completed" : "Mark done"}
                                                </button>
                                            </div>

                                            <div className="mt-4 flex flex-wrap gap-1.5">
                                                <span className={`dashboard-badge ${video ? "badge-purple" : pdf ? "badge-green" : "badge-gray"}`}>
                                                    {video ? "Animated Video" : pdf ? "Illustrated PDF" : "Guide Link"}
                                                </span>
                                                <span className="dashboard-badge badge-blue capitalize">
                                                    {training.category || "general"}
                                                </span>
                                                {training.duration ? (
                                                    <span className="dashboard-badge badge-gray">{training.duration}</span>
                                                ) : null}
                                            </div>

                                            <h3 className="mt-3 text-lg font-bold leading-snug text-[var(--ink)]">
                                                {training.title}
                                            </h3>
                                            <p className="mt-1.5 text-sm leading-6 text-[var(--mid)]">
                                                {training.description || "Step-by-step ORVA playbook to help you complete tasks accurately."}
                                            </p>
                                        </div>

                                        <div className="mt-5 flex flex-wrap gap-2">
                                            {video ? (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={() => setPreviewItem(training)}
                                                        className="btn-liquid btn-sm flex-1"
                                                    >
                                                        <Play className="h-4 w-4" />
                                                        Watch Video
                                                    </button>
                                                    <a
                                                        href={training.link}
                                                        download
                                                        className="btn-secondary btn-sm rounded-full"
                                                    >
                                                        <Download className="h-4 w-4" />
                                                        Save
                                                    </a>
                                                </>
                                            ) : pdf ? (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={() => setPreviewItem(training)}
                                                        className="btn-liquid btn-sm flex-1"
                                                    >
                                                        <Eye className="h-4 w-4" />
                                                        Read PDF
                                                    </button>
                                                    <a
                                                        href={training.link}
                                                        download
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="btn-secondary btn-sm rounded-full"
                                                    >
                                                        <Download className="h-4 w-4" />
                                                        Save
                                                    </a>
                                                </>
                                            ) : (
                                                <a
                                                    href={training.link}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="btn-liquid btn-sm w-full"
                                                >
                                                    Open Guide
                                                    <ExternalLink className="h-4 w-4" />
                                                </a>
                                            )}
                                        </div>
                                    </article>
                                );
                            })}
                        </div>
                    )}
                </section>

                {previewItem ? (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-md sm:p-6">
                        <div className={`dashboard-panel flex w-full flex-col overflow-hidden bg-[var(--white)] ${isVideoItem(previewItem) ? "max-w-4xl" : "h-[88vh] max-w-4xl"}`}>
                            <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-3.5">
                                <div className="min-w-0">
                                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--accent)]">
                                        {isVideoItem(previewItem) ? "Animated Training Video" : "Illustrated PDF Playbook"}
                                    </p>
                                    <h3 className="truncate text-base font-bold text-[var(--ink)]">{previewItem.title}</h3>
                                </div>
                                <div className="flex items-center gap-2">
                                    <a
                                        href={previewItem.link}
                                        download
                                        target="_blank"
                                        rel="noreferrer"
                                        className="btn-secondary btn-sm rounded-full"
                                    >
                                        <Download className="h-4 w-4" />
                                        Download
                                    </a>
                                    <button
                                        type="button"
                                        onClick={() => setPreviewItem(null)}
                                        className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[var(--border)] text-[var(--ink)] hover:bg-[var(--surface)]"
                                        aria-label="Close preview"
                                    >
                                        <X className="h-4 w-4" />
                                    </button>
                                </div>
                            </div>
                            {isVideoItem(previewItem) ? (
                                <div className="bg-slate-950 p-2 sm:p-4">
                                    <video
                                        src={previewItem.link}
                                        controls
                                        autoPlay
                                        playsInline
                                        className="aspect-video w-full rounded-xl bg-black"
                                    />
                                </div>
                            ) : (
                                <iframe
                                    src={previewItem.link}
                                    title={previewItem.title}
                                    className="h-full w-full flex-1 bg-[var(--surface)]"
                                />
                            )}
                        </div>
                    </div>
                ) : null}
            </DashboardShell>
        </AuthGate>
    );
}
