"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
    Loader2,
    LockKeyhole,
    LogOut,
    Mail,
    MessageCircle,
    Phone,
    RefreshCw,
    ShieldCheck,
    Sparkles,
} from "lucide-react";
import { supabase } from "../app/lib/supabase";
import { dashboardForRole, getUserRole } from "../app/lib/authRouting";
import { BRAND } from "../config/branding";
import { buildAdminWhatsAppPurchaseUrl } from "../app/lib/planCatalog";

const TrialStatusContext = createContext(null);

// Module-level session cache so switching dashboard tabs is 0ms instant (no 10s re-check spinner)
const AUTH_CACHE_TTL_MS = 5 * 60 * 1000;
let cachedWorkspaceAccess = null;

function clearWorkspaceAccessCache() {
    cachedWorkspaceAccess = null;
}

function getFreshCachedAccess(allowedRoleKey, requireBusinessPro) {
    if (!cachedWorkspaceAccess) return null;
    if (Date.now() - cachedWorkspaceAccess.ts > AUTH_CACHE_TTL_MS) return null;
    if (cachedWorkspaceAccess.status === "trial_expired") return null;
    const trialEndsAt = cachedWorkspaceAccess.trialInfo?.trialEndsAt;
    if (cachedWorkspaceAccess.trialInfo?.isTrial && !cachedWorkspaceAccess.trialInfo?.isPaid && trialEndsAt) {
        const endMs = new Date(trialEndsAt).getTime();
        if (Number.isFinite(endMs) && Date.now() >= endMs) {
            cachedWorkspaceAccess = null;
            return null;
        }
    }
    const allowedList = allowedRoleKey.split("|");
    if (!allowedList.includes(cachedWorkspaceAccess.role)) return null;
    if (requireBusinessPro && cachedWorkspaceAccess.role !== "admin" && !cachedWorkspaceAccess.trialInfo?.businessProEnabled) {
        return null;
    }
    return cachedWorkspaceAccess;
}

export function useTrialStatus() {
    return useContext(TrialStatusContext);
}

function AuthLoading() {
    return (
        <main className="gradient-page flex min-h-screen items-center justify-center px-5">
            <div className="dashboard-panel w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-xl">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                    <Loader2 className="h-6 w-6 animate-spin" />
                </div>
                <h1 className="mt-4 text-lg font-bold tracking-[-0.02em] text-slate-900 sm:text-xl">
                    Checking your workspace access
                </h1>
                <p className="mt-1.5 text-xs leading-5 text-slate-600 sm:text-sm">
                    ORVA is confirming your account, role, and access window.
                </p>
            </div>
        </main>
    );
}

function AuthError({ onRetry }) {
    return (
        <main className="gradient-page flex min-h-screen items-center justify-center px-5">
            <div className="dashboard-panel w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-xl">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
                    <ShieldCheck className="h-6 w-6" />
                </div>
                <h1 className="mt-4 text-lg font-bold tracking-[-0.02em] text-slate-900 sm:text-xl">
                    Could not check access
                </h1>
                <p className="mt-1.5 text-xs leading-5 text-slate-600 sm:text-sm">
                    We could not reach the workspace service. Please retry in a moment.
                </p>
                <button type="button" onClick={onRetry} className="btn-liquid mt-5">
                    Retry
                </button>
            </div>
        </main>
    );
}

function formatTrialIst(value) {
    if (!value) return "";
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return "";
    return new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
    }).format(parsed) + " IST";
}

function TrialExpiredWindow({ trialInfo, email, onRefresh, onLogout, checking }) {
    const [selectedPlanSlug, setSelectedPlanSlug] = useState("orva-growth");
    const contactEmail = trialInfo?.adminContact?.email || BRAND.supportEmail;
    const contactPhone = trialInfo?.adminContact?.phone || "+91 92813 07982";
    const telDigits = contactPhone.replace(/[^\d+]/g, "") || "+919281307982";
    const whatsappUrl = trialInfo?.adminContact?.whatsappUrl
        || "https://wa.me/919281307982?text=Hi%20ORVA%20Admin%2C%20my%207-day%20free%20trial%20has%20ended.%20Please%20share%20payment%20details%20to%20activate%20my%20account.";
    const registeredLabel = formatTrialIst(trialInfo?.registeredAt);
    const endedLabel = formatTrialIst(trialInfo?.trialEndsAt);

    return (
        <main className="gradient-page relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10 sm:px-6">
            <div aria-hidden="true" className="liquid-orb pointer-events-none absolute -left-24 top-10 h-80 w-80 rounded-full bg-blue-500/15 blur-3xl" />
            <div aria-hidden="true" className="liquid-orb-delayed pointer-events-none absolute -right-24 bottom-10 h-80 w-80 rounded-full bg-sky-400/15 blur-3xl" />

            <section className="dashboard-panel relative w-full max-w-xl overflow-hidden p-6 sm:p-9">
                <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#1b4fd8] via-[#38bdf8] to-[#10b981]" />

                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-[linear-gradient(135deg,#1b4fd8,#3b72f6)] text-white shadow-xl shadow-blue-600/25">
                    <LockKeyhole className="h-8 w-8" />
                </div>

                <div className="mt-5 text-center">
                    <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[var(--warn)]">
                        7-Day Free Trial Ended
                    </p>
                    <h1 className="mt-2.5 text-2xl font-bold tracking-[-0.03em] text-[var(--ink)] sm:text-3xl">
                        Contact ORVA Admin to continue
                    </h1>
                    <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[var(--mid)]">
                        Your 7-day free trial from registration has ended. Please contact the ORVA Admin on the official mobile number below to complete payment and activate your account immediately.
                    </p>
                </div>

                <div className="mt-5 rounded-2xl border border-blue-200 bg-blue-50/75 p-4">
                    <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-blue-700">
                        Choose Your Plan &amp; Activate via ORVA Admin
                    </p>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                        {[
                            { slug: "initial-setup", name: "Registration / Setup", price: "₹1,999", sub: "One-time setup" },
                            { slug: "orva-growth", name: "ORVA Growth", price: "₹3,999", sub: "For 3 months" },
                            { slug: "orva-growth-human", name: "Growth + Human", price: "₹7,999", sub: "Done-for-you · 3 mo" },
                            { slug: "business-pro", name: "Business Pro", price: "₹5,999", sub: "All-in-one · 3 mo" },
                            { slug: "business-pro-human", name: "Pro + Human", price: "₹14,999", sub: "Complete DFY · 3 mo" },
                            { slug: "managed-ads", name: "Managed Ads", price: "₹4,999", sub: "/mo + ad budget" },
                        ].map((opt) => (
                            <button
                                key={opt.slug}
                                type="button"
                                onClick={() => setSelectedPlanSlug(opt.slug)}
                                className={`cursor-pointer rounded-xl border p-2.5 text-left transition ${
                                    selectedPlanSlug === opt.slug
                                        ? "border-blue-600 bg-blue-600 text-white shadow-sm"
                                        : "border-blue-200 bg-white text-slate-900 hover:border-blue-400"
                                }`}
                            >
                                <div className="flex items-center justify-between gap-1 text-xs font-extrabold">
                                    <span>{opt.name}</span>
                                    <span>{opt.price}</span>
                                </div>
                                <div className={`mt-0.5 text-[10px] font-semibold ${selectedPlanSlug === opt.slug ? "text-blue-100" : "text-slate-500"}`}>
                                    {opt.sub}
                                </div>
                            </button>
                        ))}
                    </div>
                    <div className="mt-3">
                        <a
                            href={buildAdminWhatsAppPurchaseUrl(
                                selectedPlanSlug === "initial-setup"
                                    ? "One-Time Registration & Setup"
                                    : selectedPlanSlug === "orva-growth-human"
                                        ? "ORVA Growth + Human Specialist"
                                        : selectedPlanSlug === "business-pro"
                                            ? "ORVA Business Pro"
                                            : selectedPlanSlug === "business-pro-human"
                                                ? "ORVA Business Pro + Human Specialist"
                                                : selectedPlanSlug === "managed-ads"
                                                    ? "Managed Ads Add-On"
                                                    : "ORVA Growth",
                                selectedPlanSlug === "initial-setup"
                                    ? "₹1,999 one-time"
                                    : selectedPlanSlug === "orva-growth-human"
                                        ? "₹7,999 for 3 months"
                                        : selectedPlanSlug === "business-pro"
                                            ? "₹5,999 for 3 months"
                                            : selectedPlanSlug === "business-pro-human"
                                                ? "₹14,999 for 3 months"
                                                : selectedPlanSlug === "managed-ads"
                                                    ? "₹4,999/month + ad budget"
                                                    : "₹3,999 for 3 months"
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="orva-liquid-pill-btn inline-flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-sm font-extrabold"
                        >
                            <MessageCircle className="h-4 w-4" />
                            WhatsApp Admin to Activate Selected Plan
                        </a>
                    </div>
                </div>

                <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-center">
                    <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-emerald-700">ORVA Admin Mobile / WhatsApp</p>
                    <a
                        href={`tel:${telDigits}`}
                        className="mt-1 inline-block text-2xl font-black tracking-tight text-emerald-950 hover:underline sm:text-3xl"
                    >
                        {contactPhone}
                    </a>
                </div>

                <div className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-sm">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-[var(--mid)]">Account</span>
                        <span className="truncate font-semibold text-[var(--ink)]">{email || "Business Owner"}</span>
                    </div>
                    {registeredLabel ? (
                        <div className="mt-2 flex items-center justify-between gap-2">
                            <span className="text-[var(--mid)]">Registered On</span>
                            <span className="font-semibold text-[var(--ink)]">{registeredLabel}</span>
                        </div>
                    ) : null}
                    {endedLabel ? (
                        <div className="mt-2 flex items-center justify-between gap-2">
                            <span className="text-[var(--mid)]">7-Day Trial Ended</span>
                            <span className="font-semibold text-[var(--danger)]">{endedLabel}</span>
                        </div>
                    ) : null}
                    <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="text-[var(--mid)]">Admin Email</span>
                        <span className="truncate font-semibold text-[var(--accent)]">{contactEmail}</span>
                    </div>
                </div>

                <div className="mt-6 grid gap-3 sm:grid-cols-2">
                    <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-liquid w-full bg-[linear-gradient(135deg,#16a34a,#10b981)]"
                    >
                        <MessageCircle className="h-4 w-4" />
                        WhatsApp Admin
                    </a>
                    <a
                        href={`tel:${telDigits}`}
                        className="btn-liquid w-full"
                    >
                        <Phone className="h-4 w-4" />
                        Call {contactPhone}
                    </a>
                </div>

                <div className="mt-3 text-center">
                    <a
                        href={`mailto:${contactEmail}?subject=${encodeURIComponent("Activate my ORVA Business Account")}&body=${encodeURIComponent(`Hi ORVA Admin,\n\nMy 7-day free trial ended for ${email || "my account"}. Please share payment instructions to activate my account.\n`)}`}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--accent)] hover:underline"
                    >
                        <Mail className="h-3.5 w-3.5" />
                        Or email {contactEmail}
                    </a>
                </div>

                <div className="mt-4 flex flex-col gap-2.5 border-t border-[var(--border)] pt-4 sm:flex-row sm:items-center sm:justify-between">
                    <button
                        type="button"
                        onClick={onRefresh}
                        disabled={checking}
                        className="btn-ghost rounded-full text-xs"
                    >
                        <RefreshCw className={`h-3.5 w-3.5 ${checking ? "animate-spin" : ""}`} />
                        {checking ? "Checking activation..." : "Already paid? Refresh access"}
                    </button>
                    <button
                        type="button"
                        onClick={onLogout}
                        className="btn-ghost rounded-full text-xs"
                    >
                        <LogOut className="h-3.5 w-3.5" />
                        Logout
                    </button>
                </div>

                <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-xs text-[var(--muted)]">
                    <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
                    Your uploaded photos and products stay safely saved while you activate.
                </p>
            </section>
        </main>
    );
}

function BusinessProLockedWindow({ email, onRefresh, checking, onBack }) {
    const phoneDisplay = "+91 92813 07982";
    const whatsappUrl = "https://wa.me/919281307982?text=Hi%20ORVA%20Admin%2C%20I%20would%20like%20to%20activate%20ORVA%20Business%20Pro%20Studio%20(%E2%82%B930%2C000)%20for%20my%20account.";

    return (
        <main className="gradient-page flex min-h-screen items-center justify-center px-4 py-10">
            <section className="dashboard-panel w-full max-w-lg p-7 text-center sm:p-9">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-[var(--accent-light)] text-[var(--accent)]">
                    <LockKeyhole className="h-8 w-8" />
                </div>
                <p className="mt-5 text-xs font-extrabold uppercase tracking-[0.2em] text-[var(--accent)]">
                    Admin-Enabled Add-On · ₹30,000
                </p>
                <h1 className="mt-2 text-2xl font-extrabold tracking-[-0.03em] text-[var(--ink)] sm:text-3xl">
                    ORVA Business Pro Studio
                </h1>
                <p className="mt-3 text-sm leading-6 text-[var(--mid)]">
                    Business Pro Studio is reserved for approved Business Pro accounts. Contact ORVA Admin to unlock per-item margin &amp; GST billing, Estimates, Quotations, Proforma Invoices, Tally/Zoho sync, overdue payment alerts, and customer order/service tracking.
                </p>
                {email ? (
                    <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
                        Signed in as: <span className="font-bold text-slate-900">{email}</span>
                    </p>
                ) : null}

                <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
                    <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-liquid justify-center rounded-full px-5 py-3 text-sm font-extrabold"
                    >
                        <MessageCircle className="h-4 w-4" />
                        Contact Admin on WhatsApp
                    </a>
                    <a
                        href="tel:+919281307982"
                        className="btn-secondary justify-center rounded-full px-5 py-3 text-sm font-bold"
                    >
                        <Phone className="h-4 w-4" />
                        {phoneDisplay}
                    </a>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-center gap-3 border-t border-slate-200 pt-4">
                    <button
                        type="button"
                        onClick={onRefresh}
                        disabled={checking}
                        className="btn-ghost rounded-full text-xs"
                    >
                        <RefreshCw className={`h-3.5 w-3.5 ${checking ? "animate-spin" : ""}`} />
                        {checking ? "Checking..." : "I've Been Approved — Refresh"}
                    </button>
                    <button
                        type="button"
                        onClick={onBack}
                        className="btn-ghost rounded-full text-xs"
                    >
                        Back to ORVA Dashboard
                    </button>
                </div>
            </section>
        </main>
    );
}

export function AuthGate({ allowedRoles, requireBusinessPro = false, children }) {
    const router = useRouter();
    const pathname = usePathname();
    const allowedRoleKey = (Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles]).join("|");
    const initialCache = getFreshCachedAccess(allowedRoleKey, requireBusinessPro);
    const [status, setStatus] = useState(initialCache ? initialCache.status : "checking");
    const [trialInfo, setTrialInfo] = useState(initialCache ? initialCache.trialInfo : null);
    const [userEmail, setUserEmail] = useState(initialCache ? initialCache.email : "");
    const [rechecking, setRechecking] = useState(false);

    const checkTrialAccess = async () => {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData.session?.access_token || "";
        if (!token) return null;

        const response = await fetch("/api/client/trial-status", {
            headers: { Authorization: `Bearer ${token}` },
            cache: "no-store",
        });
        if (!response.ok) return null;
        return response.json();
    };

    useEffect(() => {
        let isMounted = true;

        const checkAccess = async (forceRefresh = false) => {
            const allowedRoleList = allowedRoleKey.split("|");

            if (!forceRefresh) {
                const fresh = getFreshCachedAccess(allowedRoleKey, requireBusinessPro);
                if (fresh) {
                    setUserEmail(fresh.email || "");
                    setTrialInfo(fresh.trialInfo || null);
                    setStatus(fresh.status);
                    return;
                }
            }

            setStatus((prev) => (prev === "ready" ? "ready" : "checking"));

            try {
                const {
                    data: { user },
                } = await supabase.auth.getUser();

                if (!isMounted) return;

                if (!user) {
                    clearWorkspaceAccessCache();
                    router.replace("/auth");
                    return;
                }

                const email = user.email || "";
                setUserEmail(email);
                const role = await getUserRole(user.id);

                if (!isMounted) return;

                if (!allowedRoleList.includes(role)) {
                    clearWorkspaceAccessCache();
                    router.replace(dashboardForRole(role));
                    return;
                }

                let nextTrialInfo = null;
                let nextStatus = "ready";

                if (role === "client") {
                    const trial = await checkTrialAccess().catch(() => null);
                    if (!isMounted) return;
                    if (!trial) {
                        clearWorkspaceAccessCache();
                        setStatus("error");
                        return;
                    }
                    nextTrialInfo = trial;
                    setTrialInfo(trial);
                    if (!trial.accessGranted || trial.trialExpired) {
                        nextStatus = "trial_expired";
                    } else if (requireBusinessPro && !trial?.businessProEnabled) {
                        nextStatus = "business_pro_locked";
                    }
                } else if (role === "admin") {
                    nextTrialInfo = {
                        accessGranted: true,
                        isPaid: true,
                        isTrial: false,
                        trialExpired: false,
                        businessProEnabled: true,
                        role: "admin",
                    };
                    setTrialInfo(nextTrialInfo);
                } else {
                    setTrialInfo(null);
                    if (requireBusinessPro) {
                        nextStatus = "business_pro_locked";
                    }
                }

                cachedWorkspaceAccess = {
                    userId: user.id,
                    email,
                    role,
                    trialInfo: nextTrialInfo,
                    status: nextStatus,
                    ts: Date.now(),
                };
                setStatus(nextStatus);
            } catch (error) {
                if (!isMounted) return;
                console.warn("Could not check workspace access.", error?.message || error);
                setStatus("error");
            }
        };

        checkAccess(false);

        const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
            if (!session?.user || event === "SIGNED_OUT") {
                clearWorkspaceAccessCache();
                router.replace("/auth");
                return;
            }
            if (event === "SIGNED_IN" || event === "USER_UPDATED") {
                checkAccess(true);
            }
        });

        return () => {
            isMounted = false;
            listener.subscription.unsubscribe();
        };
    }, [allowedRoleKey, requireBusinessPro, router]);

    // Live watcher: monitor the 7-day window from registration every minute and lock immediately on expiry.
    useEffect(() => {
        if (status !== "ready" || !trialInfo?.isTrial || trialInfo?.isPaid || !trialInfo?.trialEndsAt) return undefined;
        const endMs = new Date(trialInfo.trialEndsAt).getTime();
        if (!Number.isFinite(endMs)) return undefined;

        const tick = () => {
            const remainingMs = endMs - Date.now();
            if (remainingMs <= 0) {
                setTrialInfo((prev) => (prev ? { ...prev, accessGranted: false, trialExpired: true, daysRemaining: 0, hoursRemaining: 0 } : prev));
                setStatus("trial_expired");
                return;
            }
            const daysRemaining = Math.floor(remainingMs / (24 * 60 * 60 * 1000));
            const hoursRemaining = Math.max(0, Math.ceil((remainingMs - daysRemaining * 24 * 60 * 60 * 1000) / (60 * 60 * 1000)));
            setTrialInfo((prev) => (prev ? { ...prev, daysRemaining, hoursRemaining } : prev));
        };

        tick();
        const timer = window.setInterval(tick, 60 * 1000);
        return () => window.clearInterval(timer);
    }, [status, trialInfo?.isPaid, trialInfo?.isTrial, trialInfo?.trialEndsAt]);

    const handleRefreshTrial = async () => {
        setRechecking(true);
        try {
            const trial = await checkTrialAccess();
            setTrialInfo(trial);
            if (requireBusinessPro) {
                if (trial?.accessGranted && trial?.businessProEnabled) {
                    setStatus("ready");
                }
            } else if (trial?.accessGranted) {
                setStatus("ready");
            }
        } finally {
            setRechecking(false);
        }
    };

    const handleLogout = async () => {
        clearWorkspaceAccessCache();
        await supabase.auth.signOut();
        router.replace("/auth");
    };

    if (status === "business_pro_locked") {
        return (
            <BusinessProLockedWindow
                email={userEmail}
                onRefresh={handleRefreshTrial}
                checking={rechecking}
                onBack={() => router.replace("/dashboard")}
            />
        );
    }

    if (status === "trial_expired") {
        return (
            <TrialExpiredWindow
                trialInfo={trialInfo}
                email={userEmail}
                onRefresh={handleRefreshTrial}
                onLogout={handleLogout}
                checking={rechecking}
            />
        );
    }

    if (status !== "ready") {
        if (status === "error") {
            return <AuthError onRetry={() => window.location.reload()} />;
        }

        return <AuthLoading />;
    }

    return (
        <TrialStatusContext.Provider value={trialInfo}>
            {children}
        </TrialStatusContext.Provider>
    );
}

export function AuthRedirectLoading() {
    return (
        <main className="gradient-page flex min-h-[calc(100vh-80px)] items-center justify-center px-6">
            <div className="dashboard-panel w-full max-w-md p-8 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent-light)] text-[var(--accent)]">
                    <ShieldCheck className="h-7 w-7" />
                </div>
                <h1 className="mt-5 text-2xl font-bold tracking-[-0.03em] text-[var(--ink)]">
                    Preparing your ORVA workspace
                </h1>
                <p className="mt-2 text-sm leading-6 text-[var(--mid)]">
                    One moment while we check your session.
                </p>
            </div>
        </main>
    );
}
