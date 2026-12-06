"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
    Clock3,
    Loader2,
    LockKeyhole,
    LogOut,
    Mail,
    MessageCircle,
    RefreshCw,
    ShieldCheck,
    Sparkles,
} from "lucide-react";
import { supabase } from "../app/lib/supabase";
import { dashboardForRole, getUserRole } from "../app/lib/authRouting";
import { BRAND } from "../config/branding";

const TrialStatusContext = createContext(null);

export function useTrialStatus() {
    return useContext(TrialStatusContext);
}

function AuthLoading() {
    return (
        <main className="gradient-page flex min-h-screen items-center justify-center px-6">
            <div className="dashboard-panel w-full max-w-md p-8 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent-light)] text-[var(--accent)]">
                    <Loader2 className="h-7 w-7 animate-spin" />
                </div>
                <h1 className="mt-5 text-2xl font-bold tracking-[-0.03em] text-[var(--ink)]">
                    Checking your workspace access
                </h1>
                <p className="mt-2 text-sm leading-6 text-[var(--mid)]">
                    ORVA is confirming your account, role, and access window.
                </p>
            </div>
        </main>
    );
}

function AuthError({ onRetry }) {
    return (
        <main className="gradient-page flex min-h-screen items-center justify-center px-6">
            <div className="dashboard-panel w-full max-w-md p-8 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--danger-bg)] text-[var(--danger)]">
                    <ShieldCheck className="h-7 w-7" />
                </div>
                <h1 className="mt-5 text-2xl font-bold tracking-[-0.03em] text-[var(--ink)]">
                    Could not check access
                </h1>
                <p className="mt-2 text-sm leading-6 text-[var(--mid)]">
                    We could not reach the workspace service. Please retry in a moment.
                </p>
                <button type="button" onClick={onRetry} className="btn-liquid mt-6">
                    Retry
                </button>
            </div>
        </main>
    );
}

function TrialExpiredWindow({ trialInfo, email, onRefresh, onLogout, checking }) {
    const contactEmail = trialInfo?.adminContact?.email || BRAND.supportEmail;
    const contactPhone = trialInfo?.adminContact?.phone || "+91 92813 07982";
    const whatsappUrl = trialInfo?.adminContact?.whatsappUrl
        || "https://wa.me/919281307982?text=Hi%20ORVA%20Admin%2C%20my%203-day%20free%20trial%20has%20ended.%20Please%20share%20payment%20details%20to%20activate%20my%20account.";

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
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--warn-bg)] px-3.5 py-1 text-xs font-bold text-[var(--warn)]">
                        <Clock3 className="h-3.5 w-3.5" />
                        3-Day Free Trial Ended
                    </span>
                    <h1 className="mt-4 text-2xl font-bold tracking-[-0.03em] text-[var(--ink)] sm:text-3xl">
                        Contact ORVA Admin to continue
                    </h1>
                    <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[var(--mid)]">
                        Your 3-day free trial for testing ORVA has finished. Online checkout is coming soon — please contact the ORVA Admin to complete your payment and unlock full access right away.
                    </p>
                </div>

                <div className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-sm">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-[var(--mid)]">Account</span>
                        <span className="truncate font-semibold text-[var(--ink)]">{email || "Business Owner"}</span>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="text-[var(--mid)]">Admin Phone / WhatsApp</span>
                        <span className="font-semibold text-[var(--ink)]">{contactPhone}</span>
                    </div>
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
                        href={`mailto:${contactEmail}?subject=${encodeURIComponent("Activate my ORVA Business Account")}&body=${encodeURIComponent(`Hi ORVA Admin,\n\nMy 3-day free trial ended for ${email || "my account"}. Please share payment instructions to activate my account.\n`)}`}
                        className="btn-secondary w-full rounded-full"
                    >
                        <Mail className="h-4 w-4" />
                        Email Admin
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

export function AuthGate({ allowedRoles, children }) {
    const router = useRouter();
    const pathname = usePathname();
    const [status, setStatus] = useState("checking");
    const [trialInfo, setTrialInfo] = useState(null);
    const [userEmail, setUserEmail] = useState("");
    const [rechecking, setRechecking] = useState(false);
    const allowedRoleKey = (Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles]).join("|");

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

        const checkAccess = async () => {
            const allowedRoleList = allowedRoleKey.split("|");
            setStatus("checking");

            try {
                const {
                    data: { user },
                } = await supabase.auth.getUser();

                if (!isMounted) return;

                if (!user) {
                    router.replace("/auth");
                    return;
                }

                setUserEmail(user.email || "");
                const role = await getUserRole(user.id);

                if (!isMounted) return;

                if (!allowedRoleList.includes(role)) {
                    router.replace(dashboardForRole(role));
                    return;
                }

                if (role === "client") {
                    const trial = await checkTrialAccess().catch(() => null);
                    if (!isMounted) return;
                    setTrialInfo(trial);
                    if (trial && trial.trialExpired && !trial.accessGranted) {
                        setStatus("trial_expired");
                        return;
                    }
                } else {
                    setTrialInfo(null);
                }

                setStatus("ready");
            } catch (error) {
                if (!isMounted) return;
                console.warn("Could not check workspace access.", error?.message || error);
                setStatus("error");
            }
        };

        checkAccess();

        const { data: listener } = supabase.auth.onAuthStateChange((_, session) => {
            if (!session?.user) {
                router.replace("/auth");
                return;
            }

            checkAccess();
        });

        return () => {
            isMounted = false;
            listener.subscription.unsubscribe();
        };
    }, [allowedRoleKey, pathname, router]);

    const handleRefreshTrial = async () => {
        setRechecking(true);
        try {
            const trial = await checkTrialAccess();
            setTrialInfo(trial);
            if (trial?.accessGranted) {
                setStatus("ready");
            }
        } finally {
            setRechecking(false);
        }
    };

    const handleLogout = async () => {
        await supabase.auth.signOut();
        router.replace("/auth");
    };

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
