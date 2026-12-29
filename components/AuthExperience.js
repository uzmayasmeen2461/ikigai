"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
    ArrowRight,
    BadgeCheck,
    BriefcaseBusiness,
    CheckCircle2,
    Eye,
    EyeOff,
    Loader2,
    LockKeyhole,
    Mail,
    ShieldCheck,
    Sparkles,
    TriangleAlert,
    UserRound,
    UsersRound,
} from "lucide-react";
import { supabase } from "../app/lib/supabase";
import { dashboardForRole, getUserRole } from "../app/lib/authRouting";

const roleOptions = [
    {
        value: "client",
        title: "I am a Business Owner",
        helper: "Upload photos from mobile, build AI inventory, and export to Instagram & Facebook.",
        icon: BriefcaseBusiness,
    },
    {
        value: "worker",
        title: "I am an ORVA Worker",
        helper: "Log in to the specialist dashboard to manage assigned setups and client tasks.",
        icon: UsersRound,
    },
];

const trustPoints = [
    "Mobile photo uploads",
    "AI inventory lists",
    "IG & FB publishing",
];

const checkoutIntentKey = "ikigai_pending_service_checkout";

function normalizeEmail(value = "") {
    return value.trim().toLowerCase();
}

function isValidEmail(value = "") {
    const normalizedEmail = normalizeEmail(value);
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(normalizedEmail);
}

function withTimeout(promise, timeoutMs, message) {
    return Promise.race([
        promise,
        new Promise((_, reject) => {
            window.setTimeout(() => reject(new Error(message)), timeoutMs);
        }),
    ]);
}

function withFallbackTimeout(promise, timeoutMs, fallback) {
    return Promise.race([
        promise,
        new Promise((resolve) => {
            window.setTimeout(() => resolve(fallback), timeoutMs);
        }),
    ]);
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 7000) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), timeoutMs);

    try {
        return await fetch(url, {
            ...options,
            signal: controller.signal,
        });
    } finally {
        window.clearTimeout(timeout);
    }
}

function checkoutIntentPath(role) {
    if (typeof window === "undefined" || role !== "client") return "";

    try {
        const rawIntent = window.localStorage.getItem(checkoutIntentKey);
        if (!rawIntent) return "";

        const intent = JSON.parse(rawIntent);
        if (!intent?.serviceType) return "";

        return `/services?checkout=${encodeURIComponent(intent.serviceType)}`;
    } catch {
        return "";
    }
}

function redirectToPath(router, path) {
    router.replace(path);

    window.setTimeout(() => {
        const targetPath = path.split("?")[0];
        if (window.location.pathname !== targetPath) {
            window.location.assign(path);
        }
    }, 700);
}

function Message({ type, children }) {
    if (!children) return null;

    const isError = type === "error";

    return (
        <div
            className={`flex gap-3 rounded-2xl border p-4 text-sm leading-6 ${
                isError
                    ? "border-red-200 bg-red-50 text-red-700"
                    : "border-green-200 bg-green-50 text-green-700"
            }`}
        >
            {isError ? (
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <p>{children}</p>
        </div>
    );
}

function AuthModeToggle({ unified, href, active, onClick, children }) {
    const className = `cursor-pointer rounded-full px-4 py-2.5 text-center text-sm font-semibold transition-all duration-200 ${
        active
            ? "bg-[var(--white)] text-[var(--ink)] shadow-[0_8px_20px_-6px_rgba(15,25,35,0.16)]"
            : "text-[var(--mid)] hover:text-[var(--ink)]"
    }`;

    if (unified) {
        return (
            <button type="button" onClick={onClick} className={className}>
                {children}
            </button>
        );
    }

    return (
        <Link href={href} className={className}>
            {children}
        </Link>
    );
}

export function AuthExperience({ mode = "login", unified = false }) {
    const router = useRouter();
    const [activeMode, setActiveMode] = useState(mode);
    const isSignup = activeMode === "signup";
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [role, setRole] = useState("client");
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [errors, setErrors] = useState({});
    const [message, setMessage] = useState({ type: "", text: "" });

    useEffect(() => {
        let cancelled = false;

        async function redirectExistingSession() {
            try {
                const { data } = await supabase.auth.getSession();
                const userId = data.session?.user?.id;

                if (!userId || cancelled) return;

                setLoading(true);
                setMessage({ type: "success", text: "Opening your workspace..." });

                const userRole = await withFallbackTimeout(
                    getUserRole(userId),
                    2000,
                    "client"
                );

                if (!cancelled) {
                    redirectToPath(router, dashboardForRole(userRole));
                }
            } catch {
                if (!cancelled) setLoading(false);
            }
        }

        redirectExistingSession();

        return () => {
            cancelled = true;
        };
    }, [router]);

    const validate = () => {
        const nextErrors = {};
        const normalizedEmail = normalizeEmail(email);

        if (!normalizedEmail) {
            nextErrors.email = "Email is required.";
        } else if (!isValidEmail(normalizedEmail)) {
            nextErrors.email = "Enter a proper email address.";
        }

        if (!password) {
            nextErrors.password = "Password is required.";
        } else if (isSignup && password.length < 6) {
            nextErrors.password = "Password must be at least 6 characters.";
        }

        if (isSignup && !["client", "worker"].includes(role)) {
            nextErrors.role = "Choose one option to continue.";
        }

        setErrors(nextErrors);
        return Object.keys(nextErrors).length === 0;
    };

    const handleLogin = async () => {
        if (!validate()) return;

        setLoading(true);
        setMessage({ type: "", text: "" });
        const normalizedEmail = normalizeEmail(email);

        try {
            const response = await fetchWithTimeout("/api/auth/login", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    email: normalizedEmail,
                    password,
                }),
            });
            const data = await response.json();

            if (!response.ok) {
                setLoading(false);
                setMessage({ type: "error", text: data.error || "Could not login. Please try again." });
                return;
            }

            const { error: sessionError } = await withTimeout(
                supabase.auth.setSession({
                    access_token: data.session.access_token,
                    refresh_token: data.session.refresh_token,
                }),
                5000,
                "Saving login session took too long."
            );

            if (sessionError) {
                setLoading(false);
                setMessage({ type: "error", text: sessionError.message || "Could not save login session." });
                return;
            }

            const userRole = data.role || "client";

            setMessage({ type: "success", text: "Login successful. Opening your workspace..." });

            const pendingCheckoutPath = checkoutIntentPath(userRole);
            redirectToPath(router, pendingCheckoutPath || dashboardForRole(userRole));
        } catch (error) {
            setLoading(false);
            setMessage({
                type: "error",
                text: error?.name === "AbortError"
                    ? "Login is taking too long. Check your Supabase connection and try again."
                    : error?.message === "Failed to fetch"
                    ? "Could not reach ORVA login service. Check your connection and try again."
                    : error?.message || "Could not login. Please try again.",
            });
        }
    };

    const handleSignup = async () => {
        if (!validate()) return;

        setLoading(true);
        setMessage({ type: "", text: "" });
        const normalizedEmail = normalizeEmail(email);

        try {
            const { data, error } = await supabase.auth.signUp({
                email: normalizedEmail,
                password,
            });

            if (error) {
                setLoading(false);
                setMessage({ type: "error", text: error.message });
                return;
            }

            if (!data.user) {
                setLoading(false);
                setMessage({
                    type: "success",
                    text: "Please check your email to complete signup.",
                });
                return;
            }

            const { error: insertError } = await supabase.from("users").insert([
                {
                    id: data.user.id,
                    role,
                    name: normalizedEmail,
                },
            ]);

            if (insertError) {
                setLoading(false);
                setMessage({ type: "error", text: insertError.message });
                return;
            }

            fetchWithTimeout("/api/auth/registration-notification", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    userId: data.user.id,
                    email: normalizedEmail,
                    role,
                }),
            }, 5000).catch((notificationError) => {
                console.warn("Could not send registration notification.", notificationError?.message || notificationError);
            });

            const nextPath = checkoutIntentPath(role) || dashboardForRole(role);

            setEmail("");
            setPassword("");
            setRole("client");
            setErrors({});
            setLoading(false);
            setMessage({
                type: "success",
                text: "Account created. Opening your ORVA workspace...",
            });

            window.setTimeout(() => {
                redirectToPath(router, nextPath);
            }, 650);
        } catch (error) {
            setLoading(false);
            setMessage({
                type: "error",
                text: error?.message === "Failed to fetch"
                    ? "Could not reach ORVA signup service. Check your connection and try again."
                    : error?.message || "Could not create account. Please try again.",
            });
        }
    };

    const submit = (event) => {
        event.preventDefault();
        if (isSignup) {
            handleSignup();
        } else {
            handleLogin();
        }
    };

    return (
        <main className="gradient-page flex min-h-screen flex-col items-center justify-center px-4 py-8 sm:px-6">
            <section className="w-full max-w-[420px] rounded-3xl border border-[var(--border)] bg-[var(--white)] p-6 shadow-xl shadow-slate-900/5 sm:p-8">
                {/* Clean Native-App Brand Header */}
                <div className="mb-6 flex flex-col items-center text-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                        src="/icons/orva-alpha-icon-192.png"
                        alt="ORVA"
                        className="h-14 w-14 rounded-2xl shadow-md shadow-blue-600/20"
                    />
                    <h1 className="mt-3.5 text-2xl font-bold tracking-[-0.03em] text-[var(--ink)]">
                        {isSignup ? "Create ORVA Account" : "Sign in to ORVA"}
                    </h1>
                </div>

                {/* Simple Login / Sign Up Switcher */}
                <div className="mb-6 grid grid-cols-2 rounded-full border border-[var(--border)] bg-[var(--surface)] p-1">
                    <AuthModeToggle
                        unified={unified}
                        href="/login"
                        active={!isSignup}
                        onClick={() => {
                            setActiveMode("login");
                            setErrors({});
                            setMessage({ type: "", text: "" });
                        }}
                    >
                        Login
                    </AuthModeToggle>
                    <AuthModeToggle
                        unified={unified}
                        href="/signup"
                        active={isSignup}
                        onClick={() => {
                            setActiveMode("signup");
                            setErrors({});
                            setMessage({ type: "", text: "" });
                        }}
                    >
                        Sign Up
                    </AuthModeToggle>
                </div>

                <form onSubmit={submit} className="space-y-4">
                    {isSignup && (
                        <div>
                            <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-[var(--mid)]">
                                Account Type
                            </label>
                            <div className="grid grid-cols-2 gap-2.5">
                                {roleOptions.map((option) => {
                                    const Icon = option.icon;
                                    const selected = role === option.value;
                                    const shortLabel = option.value === "client" ? "Business Owner" : "ORVA Worker";

                                    return (
                                        <button
                                            key={option.value}
                                            type="button"
                                            onClick={() => {
                                                setRole(option.value);
                                                setErrors((prev) => ({ ...prev, role: "" }));
                                            }}
                                            className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl border p-3 text-center transition ${
                                                selected
                                                    ? "border-[var(--accent)] bg-[var(--accent-light)] text-[var(--ink)] ring-1 ring-[rgba(27,79,216,0.2)]"
                                                    : "border-[var(--border)] bg-[var(--white)] text-[var(--mid)] hover:border-blue-300"
                                            }`}
                                        >
                                            <span
                                                className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                                                    selected ? "bg-[var(--accent)] text-white" : "bg-[var(--surface)] text-[var(--mid)]"
                                                }`}
                                            >
                                                <Icon className="h-4 w-4" />
                                            </span>
                                            <span className="text-xs font-bold text-[var(--ink)]">{shortLabel}</span>
                                        </button>
                                    );
                                })}
                            </div>
                            {errors.role && <p className="mt-1.5 text-xs text-red-600">{errors.role}</p>}
                        </div>
                    )}

                    <div>
                        <label className="mb-1.5 block text-xs font-semibold text-[var(--ink2)]">
                            Email
                        </label>
                        <div className="relative">
                            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
                            <input
                                type="email"
                                autoComplete="email"
                                placeholder="you@example.com"
                                value={email}
                                onChange={(e) => {
                                    setEmail(e.target.value);
                                    setErrors((prev) => ({ ...prev, email: "" }));
                                }}
                                onBlur={() => setEmail((current) => normalizeEmail(current))}
                                className={`form-field pl-10 text-sm ${errors.email ? "border-red-300 focus:border-red-300 focus:ring-red-100" : ""}`}
                            />
                        </div>
                        {errors.email && <p className="mt-1.5 text-xs text-red-600">{errors.email}</p>}
                    </div>

                    <div>
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                            <label className="block text-xs font-semibold text-[var(--ink2)]">
                                Password
                            </label>
                            {!isSignup ? (
                                <Link href="/forgot-password" className="text-xs font-semibold text-[var(--accent)] hover:underline">
                                    Forgot?
                                </Link>
                            ) : null}
                        </div>
                        <div className="relative">
                            <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
                            <input
                                type={showPassword ? "text" : "password"}
                                autoComplete={isSignup ? "new-password" : "current-password"}
                                placeholder={isSignup ? "Min. 6 characters" : "Enter password"}
                                value={password}
                                onChange={(e) => {
                                    setPassword(e.target.value);
                                    setErrors((prev) => ({ ...prev, password: "" }));
                                }}
                                className={`form-field px-10 text-sm ${errors.password ? "border-red-300 focus:border-red-300 focus:ring-red-100" : ""}`}
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword((value) => !value)}
                                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--muted)] transition hover:text-[var(--ink)]"
                                aria-label={showPassword ? "Hide password" : "Show password"}
                            >
                                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                        </div>
                        {errors.password && <p className="mt-1.5 text-xs text-red-600">{errors.password}</p>}
                    </div>

                    <Message type={message.type}>{message.text}</Message>

                    <button type="submit" disabled={loading} className="btn-liquid mt-1 w-full justify-center py-3.5 text-sm font-bold">
                        {loading ? (
                            <>
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                {isSignup ? "Creating account..." : "Signing in..."}
                            </>
                        ) : (
                            <>
                                {isSignup ? "Create Account" : "Sign In"}
                                <ArrowRight className="ml-1.5 h-4 w-4" />
                            </>
                        )}
                    </button>
                </form>

                <p className="mt-5 text-center text-xs text-[var(--mid)]">
                    {isSignup ? "Already have an account?" : "New to ORVA?"}{" "}
                    {unified ? (
                        <button
                            type="button"
                            onClick={() => {
                                setActiveMode(isSignup ? "login" : "signup");
                                setErrors({});
                                setMessage({ type: "", text: "" });
                            }}
                            className="font-bold text-[var(--accent)] hover:underline"
                        >
                            {isSignup ? "Sign In" : "Start 7-Day Free Trial"}
                        </button>
                    ) : (
                        <Link
                            href={isSignup ? "/login" : "/signup"}
                            className="font-bold text-[var(--accent)] hover:underline"
                        >
                            {isSignup ? "Sign In" : "Start 7-Day Free Trial"}
                        </Link>
                    )}
                </p>
            </section>
        </main>
    );
}
