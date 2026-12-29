"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
    Briefcase,
    CheckCircle2,
    Clock3,
    Loader2,
    LockKeyhole,
    PlusCircle,
    RefreshCw,
    Search,
    ShieldCheck,
    Sparkles,
    Trash2,
    UsersRound,
} from "lucide-react";
import { getAuthToken } from "../../app/lib/supabase";
import { AuthGate } from "../AuthGate";
import { DashboardShell } from "../DashboardShell";
import { EmptyState, FeedbackMessage, FilterTabs, SectionHeading, StatCard } from "../DashboardUI";

const filterOptions = [
    { value: "all", label: "All Business Owners" },
    { value: "business_pro", label: "Business Pro" },
    { value: "trial_active", label: "Active Trial" },
    { value: "expired", label: "Expired (Needs Payment)" },
    { value: "paid", label: "Paid / Activated" },
];

function formatDate(value) {
    if (!value) return "—";
    const parsed = new Date(value);
    if (!Number.isFinite(parsed.getTime())) return String(value);
    return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(parsed);
}

export function AdminTrialsPage() {
    const [clients, setClients] = useState([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState("all");
    const [query, setQuery] = useState("");
    const [busyId, setBusyId] = useState("");
    const [confirmDeleteClient, setConfirmDeleteClient] = useState(null);
    const [message, setMessage] = useState({ type: "", text: "" });

    const load = useCallback(async () => {
        setLoading(true);
        const token = await getAuthToken();
        const response = await fetch("/api/admin/trials", {
            headers: { Authorization: `Bearer ${token}` },
            cache: "no-store",
        });
        const result = await response.json().catch(() => ({}));
        setLoading(false);
        if (!response.ok) {
            setMessage({ type: "error", text: result.error || "Could not load business owner trials." });
            return;
        }
        setClients(result.clients || []);
    }, []);

    useEffect(() => {
        queueMicrotask(load);
    }, [load]);

    const runAction = async (clientId, payload) => {
        setBusyId(`${clientId}:${payload.action}`);
        setMessage({ type: "", text: "" });
        try {
            const token = await getAuthToken();
            const response = await fetch("/api/admin/trials", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({ clientId, ...payload }),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) {
                setMessage({ type: "error", text: result.error || "Could not update account access." });
                return;
            }
            setMessage({ type: "success", text: result.message || "Access updated." });
            await load();
        } finally {
            setBusyId("");
        }
    };

    const stats = useMemo(() => {
        const activeTrials = clients.filter((c) => c.isTrial && c.accessGranted).length;
        const expired = clients.filter((c) => !c.accessGranted).length;
        const paid = clients.filter((c) => c.isPaid && c.accessGranted).length;
        return [
            { label: "Total Businesses", value: clients.length, icon: UsersRound, accent: "bg-slate-900" },
            { label: "In 7-Day Trial", value: activeTrials, icon: Clock3, accent: "bg-blue-500" },
            { label: "Trial Expired", value: expired, icon: LockKeyhole, accent: "bg-amber-500" },
            { label: "Paid & Active", value: paid, icon: ShieldCheck, accent: "bg-emerald-500" },
        ];
    }, [clients]);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        return clients.filter((client) => {
            if (filter === "business_pro" && !client.businessProEnabled) return false;
            if (filter === "trial_active" && !(client.isTrial && client.accessGranted)) return false;
            if (filter === "expired" && client.accessGranted) return false;
            if (filter === "paid" && !(client.isPaid && client.accessGranted)) return false;
            if (!q) return true;
            return `${client.name} ${client.email} ${client.planName}`.toLowerCase().includes(q);
        });
    }, [clients, filter, query]);

    return (
        <AuthGate allowedRoles="admin">
            <DashboardShell
                role="admin"
                eyebrow="Access & Billing"
                title="Client Trials & Activations"
                description="Track every business owner's 7-day free trial and unlock full access as soon as payment is received."
            >
                <FeedbackMessage type={message.type} className="mb-5">{message.text}</FeedbackMessage>

                <section className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    {stats.map((card) => (
                        <StatCard key={card.label} {...card} />
                    ))}
                </section>

                <section className="dashboard-panel p-5 sm:p-6">
                    <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                        <SectionHeading
                            icon={ShieldCheck}
                            title="Business Owner Access Control"
                            description="First-time business owners receive 7 days of free access. After 7 days they are prompted to contact you for payment."
                            className="mb-0"
                        />
                        <button type="button" onClick={load} className="btn-secondary rounded-full">
                            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                            Refresh
                        </button>
                    </div>

                    <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                        <FilterTabs filters={filterOptions} value={filter} onChange={setFilter} />
                        <div className="relative w-full lg:max-w-xs">
                            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
                            <input
                                type="search"
                                className="form-field rounded-full pl-10"
                                value={query}
                                onChange={(event) => setQuery(event.target.value)}
                                placeholder="Search business or email..."
                            />
                        </div>
                    </div>

                    {loading ? (
                        <div className="flex items-center gap-2 py-12 text-sm text-[var(--mid)]">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Loading business accounts...
                        </div>
                    ) : !filtered.length ? (
                        <EmptyState
                            icon={UsersRound}
                            title="No matching business accounts"
                            description="New business owners who sign up will appear here with their 7-day trial status."
                        />
                    ) : (
                        <div className="grid gap-4">
                            {filtered.map((client) => {
                                const badgeClass = client.isPaid && client.accessGranted
                                    ? "badge-green"
                                    : !client.accessGranted
                                        ? "badge-red"
                                        : "badge-blue";
                                const badgeText = client.isPaid && client.accessGranted
                                    ? "Paid · Active"
                                    : !client.accessGranted
                                        ? "Trial Expired"
                                        : `Trial · ${client.daysRemaining}d ${client.hoursRemaining || 0}h left`;

                                return (
                                    <article
                                        key={client.id}
                                        className="interactive-tile flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--white)] p-5 lg:flex-row lg:items-center lg:justify-between"
                                    >
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className={`dashboard-badge ${badgeClass}`}>{badgeText}</span>
                                                <span className="dashboard-badge badge-gray">{client.planName}</span>
                                                {client.businessProEnabled ? (
                                                    <span className="dashboard-badge badge-purple">Business Pro Enabled</span>
                                                ) : null}
                                            </div>
                                            <h3 className="mt-2.5 truncate text-lg font-bold text-[var(--ink)]">{client.name}</h3>
                                            <p className="mt-0.5 truncate text-sm text-[var(--mid)]">
                                                {client.email || "Email not available"} · Joined {formatDate(client.joined_at)}
                                                {client.trialEndsAt ? ` · Ends ${formatDate(client.trialEndsAt)}` : ""}
                                            </p>
                                        </div>

                                        <div className="flex flex-wrap gap-2">
                                            <button
                                                type="button"
                                                disabled={Boolean(busyId)}
                                                onClick={() => runAction(client.id, { action: client.businessProEnabled ? "disable_business_pro" : "enable_business_pro" })}
                                                className={client.businessProEnabled ? "btn-secondary btn-sm rounded-full" : "btn-liquid btn-sm px-4"}
                                            >
                                                <Briefcase className="h-3.5 w-3.5" />
                                                {busyId === `${client.id}:enable_business_pro`
                                                    ? "Enabling..."
                                                    : busyId === `${client.id}:disable_business_pro`
                                                        ? "Removing..."
                                                        : client.businessProEnabled
                                                            ? "Revoke Business Pro"
                                                            : "Allow Business Pro"}
                                            </button>
                                            <button
                                                type="button"
                                                disabled={Boolean(busyId)}
                                                onClick={() => runAction(client.id, { action: "activate_paid", durationDays: 30 })}
                                                className="btn-liquid btn-sm px-4"
                                            >
                                                <CheckCircle2 className="h-3.5 w-3.5" />
                                                {busyId === `${client.id}:activate_paid` ? "Activating..." : "Mark Paid (30d)"}
                                            </button>
                                            <button
                                                type="button"
                                                disabled={Boolean(busyId)}
                                                onClick={() => runAction(client.id, { action: "extend_trial", extraDays: 3 })}
                                                className="btn-secondary btn-sm rounded-full"
                                            >
                                                <Sparkles className="h-3.5 w-3.5" />
                                                +3 Days Trial
                                            </button>
                                            {client.accessGranted ? (
                                                <button
                                                    type="button"
                                                    disabled={Boolean(busyId)}
                                                    onClick={() => runAction(client.id, { action: "expire_access" })}
                                                    className="btn-ghost btn-sm rounded-full"
                                                >
                                                    <LockKeyhole className="h-3.5 w-3.5" />
                                                    Pause Access
                                                </button>
                                            ) : null}
                                            <button
                                                type="button"
                                                disabled={Boolean(busyId)}
                                                onClick={() => runAction(client.id, { action: "grant_ai_credits", credits: 30 })}
                                                className="btn-secondary btn-sm rounded-full"
                                                title="Add 30 extra AI Prompt Studio credits"
                                            >
                                                <PlusCircle className="h-3.5 w-3.5 text-[var(--accent)]" />
                                                {busyId === `${client.id}:grant_ai_credits`
                                                    ? "Adding..."
                                                    : `+30 AI Credits${client.aiBonusCredits ? ` (${client.aiBonusCredits})` : ""}`}
                                            </button>
                                            <button
                                                type="button"
                                                disabled={Boolean(busyId)}
                                                onClick={() => setConfirmDeleteClient(client)}
                                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                                {busyId === `${client.id}:delete_user` ? "Removing..." : "Remove User"}
                                            </button>
                                        </div>
                                    </article>
                                );
                            })}
                        </div>
                    )}
                </section>

                {confirmDeleteClient ? (
                    <div
                        className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
                        role="dialog"
                        aria-modal="true"
                    >
                        <div className="w-full max-w-md rounded-3xl border border-[var(--border)] bg-[var(--white)] p-6 shadow-2xl">
                            <div className="flex items-center gap-3 text-red-600">
                                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-red-50">
                                    <Trash2 className="h-5 w-5" />
                                </div>
                                <div>
                                    <h3 className="text-base font-extrabold text-[var(--ink)]">Remove User Permanently?</h3>
                                    <p className="text-xs text-[var(--mid)]">This cannot be undone.</p>
                                </div>
                            </div>
                            <p className="mt-4 text-sm leading-6 text-[var(--mid)]">
                                You are about to remove <strong className="text-[var(--ink)]">{confirmDeleteClient.name}</strong>{" "}
                                ({confirmDeleteClient.email || "no email"}) along with their trial record, products, and login access.
                            </p>
                            <div className="mt-5 flex items-center justify-end gap-2">
                                <button
                                    type="button"
                                    disabled={Boolean(busyId)}
                                    onClick={() => setConfirmDeleteClient(null)}
                                    className="btn-secondary btn-sm rounded-full px-4"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    disabled={Boolean(busyId)}
                                    onClick={async () => {
                                        const target = confirmDeleteClient;
                                        setConfirmDeleteClient(null);
                                        await runAction(target.id, { action: "delete_user" });
                                    }}
                                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-red-600 px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-red-700 disabled:opacity-50"
                                >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    Yes, Remove User
                                </button>
                            </div>
                        </div>
                    </div>
                ) : null}
            </DashboardShell>
        </AuthGate>
    );
}
