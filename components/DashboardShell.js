"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
    BarChart3,
    BookOpenCheck,
    BrainCircuit,
    Briefcase,
    ClipboardList,
    Clock3,
    FileText,
    Film,
    History,
    Layers,
    Lightbulb,
    Home,
    LayoutDashboard,
    LogOut,
    Menu,
    Moon,
    Bell,
    CalendarDays,
    MessageSquareText,
    Package,
    RefreshCw,
    Send,
    Settings,
    ShieldCheck,
    Smartphone,
    Sparkles,
    Sun,
    UserCheck,
    UsersRound,
    Upload,
    Wand2,
    Wrench,
} from "lucide-react";
import { supabase } from "../app/lib/supabase";
import { BRAND } from "../config/branding";
import { useTrialStatus } from "./AuthGate";
import { BrandLogo } from "./BrandLogo";
import { FooterCreditBar } from "./FooterCreditBar";
import { LiquidQuickDock } from "./LiquidQuickDock";

const navConfig = {
    admin: [
        { label: "Operations", href: "/admin/orders", icon: LayoutDashboard },
        { label: "Client Trials", href: "/admin/trials", icon: ShieldCheck },
        { label: "AI Teammates", href: "/dashboard/ai-teammates", icon: BrainCircuit },
        { label: "Business Pro Studio", href: "/dashboard/business-pro", icon: Briefcase },
        { label: "Learning PDFs", href: "/admin/learning", icon: BookOpenCheck },
        { label: "Applications", href: "/admin/applications", icon: ClipboardList },
        { label: "Specialists", href: "/admin/partners", icon: UsersRound },
        { label: "Intelligence", href: "/admin/inventory-intelligence", icon: Lightbulb },
        { label: "Social Exports", href: "/admin/social-exports", icon: MessageSquareText },
        { label: "Reel Usage", href: "/admin/reel-usage", icon: Film },
        { label: "Reports", href: "/admin/reports", icon: BarChart3 },
    ],
    adminLegacy: [
        { label: "Orders", href: "/admin/orders", icon: LayoutDashboard },
        { label: "Applications", href: "/admin/applications", icon: ClipboardList },
        { label: "Exceptions", href: "/admin/exceptions", icon: ClipboardList },
        { label: "Assignments", href: "/admin/assignments", icon: UserCheck },
        { label: "Payments", href: "/admin/payments", icon: ShieldCheck },
        { label: "Partner Payouts", href: "/admin/partner-payouts", icon: FileText },
        { label: "Partners", href: "/admin/partners", icon: UsersRound },
        { label: "Inventory", href: "/admin/inventory", icon: ClipboardList },
        { label: "Update Tasks", href: "/admin/update-tasks", icon: RefreshCw },
        { label: "Reports", href: "/admin/reports", icon: BarChart3 },
    ],
    client: [
        { label: "Home", href: "/dashboard", icon: LayoutDashboard },
        { label: "AI Prompt Studio", href: "/dashboard/prompt-studio", icon: Wand2 },
        { label: "AI Teammates", href: "/dashboard/ai-teammates", icon: BrainCircuit },
        { label: "Add Products", href: "/dashboard/upload-inventory", icon: Upload },
        { label: "Products", href: "/dashboard/products", icon: Package },
        { label: "Reel Studio", href: "/dashboard/reel-studio", icon: Film },
        { label: "Carousel Studio", href: "/dashboard/carousel-studio", icon: Layers },
        { label: "Story Studio", href: "/dashboard/story-studio", icon: Smartphone },
        { label: "Business Pro Studio", href: "/dashboard/business-pro", icon: Briefcase, requiresBusinessPro: true },
        { label: "Publish", href: "/dashboard/connections", icon: Send },
        { label: "Weekly Calendar", href: "/dashboard?view=growth-autopilot", icon: CalendarDays },
        { label: "Insights", href: "/dashboard/inventory-intelligence", icon: Lightbulb },
        { label: "Settings", href: "/dashboard/settings", icon: Settings },
    ],
    partner: [
        { label: "My Dashboard", href: "/partner/tasks", icon: LayoutDashboard },
        { label: "Learning Hub", href: "/partner/training", icon: BookOpenCheck },
        { label: "Tools", href: "/partner/tools", icon: Wrench },
        { label: "History", href: "/partner/project-history", icon: History },
    ],
};

const roleLabels = {
    admin: "Admin",
    client: "Business Owner",
    partner: "ORVA Worker",
};

const roleSubtitles = {
    admin: "Operations control",
    client: "Sell products online",
    partner: "Specialist workspace",
};

export function DashboardShell({
    role = "client",
    eyebrow = "Workspace",
    title,
    description = "",
    children,
}) {
    const pathname = usePathname();
    const router = useRouter();
    const searchParams = useSearchParams();
    const trialInfo = useTrialStatus();
    const [menuOpen, setMenuOpen] = useState(false);
    const [email, setEmail] = useState("");
    const [notifications, setNotifications] = useState([]);
    const [activeHref, setActiveHref] = useState(pathname);
    const [theme, setTheme] = useState("light");
    const [keyboardOpen, setKeyboardOpen] = useState(false);

    const effectiveRole = trialInfo?.role === "admin" ? "admin" : role;
    const navItems = useMemo(() => {
        const list = navConfig[effectiveRole] || navConfig.client;
        if (effectiveRole !== "client") return list;
        const allowBusinessPro = Boolean(trialInfo?.businessProEnabled || trialInfo?.role === "admin");
        return list.filter((item) => !item.requiresBusinessPro || allowBusinessPro);
    }, [effectiveRole, trialInfo?.businessProEnabled, trialInfo?.role]);
    const mobileNavItems = useMemo(() => {
        if (effectiveRole !== "client") return navItems.slice(0, 4);
        const shortLabels = {
            Home: "Home",
            "AI Prompt Studio": "AI Studio",
            Products: "Products",
            "Reel Studio": "Reels",
            "Carousel Studio": "Carousel",
            "Story Studio": "Stories",
        };
        return navItems
            .filter((item) => Object.prototype.hasOwnProperty.call(shortLabels, item.label))
            .map((item) => ({ ...item, mobileLabel: shortLabels[item.label] }));
    }, [navItems, effectiveRole]);

    useEffect(() => {
        const savedTheme = window.localStorage.getItem("orva-theme");
        const nextTheme = savedTheme === "dark" ? "dark" : "light";
        document.documentElement.dataset.theme = nextTheme;
        queueMicrotask(() => setTheme(nextTheme));
    }, []);

    // Hide the floating bottom dock automatically when the mobile soft keyboard is open
    useEffect(() => {
        const isEditable = (el) => {
            if (!el) return false;
            const tag = String(el.tagName || "").toUpperCase();
            if (tag === "TEXTAREA" || tag === "SELECT") return true;
            if (tag === "INPUT") {
                const type = String(el.type || "text").toLowerCase();
                return !["checkbox", "radio", "file", "button", "submit", "reset", "range", "color"].includes(type);
            }
            return Boolean(el.isContentEditable);
        };

        const onFocusIn = (e) => {
            if (isEditable(e.target)) setKeyboardOpen(true);
        };
        const onFocusOut = () => {
            window.setTimeout(() => {
                if (!isEditable(document.activeElement)) setKeyboardOpen(false);
            }, 120);
        };
        const vv = window.visualViewport;
        const onViewportResize = () => {
            if (!vv) return;
            const shrunk = window.innerHeight - vv.height > 140;
            if (shrunk) setKeyboardOpen(true);
            else if (!isEditable(document.activeElement)) setKeyboardOpen(false);
        };

        document.addEventListener("focusin", onFocusIn);
        document.addEventListener("focusout", onFocusOut);
        vv?.addEventListener("resize", onViewportResize);
        return () => {
            document.removeEventListener("focusin", onFocusIn);
            document.removeEventListener("focusout", onFocusOut);
            vv?.removeEventListener("resize", onViewportResize);
        };
    }, []);

    const toggleTheme = () => {
        const nextTheme = theme === "dark" ? "light" : "dark";
        setTheme(nextTheme);
        document.documentElement.dataset.theme = nextTheme;
        window.localStorage.setItem("orva-theme", nextTheme);
    };

    useEffect(() => {
        supabase.auth.getUser().then(async ({ data }) => {
            setEmail(data.user?.email || "");
            if (!data.user) return;

            const { data: notificationData, error } = await supabase
                .from("notifications")
                .select("*")
                .or(`user_id.eq.${data.user.id},role.eq.${role}`)
                .order("created_at", { ascending: false })
                .limit(3);

            if (error) {
                console.warn("Could not load notifications.", error.message);
                return;
            }

            setNotifications(notificationData || []);
        }).catch((error) => {
            console.warn("Could not load dashboard session.", error?.message || error);
        });
    }, [role]);

    useEffect(() => {
        const syncActiveHref = () => {
            setActiveHref(`${window.location.pathname}${window.location.search}${window.location.hash}`);
        };

        syncActiveHref();
        window.addEventListener("hashchange", syncActiveHref);

        return () => window.removeEventListener("hashchange", syncActiveHref);
    }, [pathname, searchParams]);

    const logout = async () => {
        await supabase.auth.signOut();
        router.push("/auth");
    };

    const isActive = (href) => {
        const base = href.split("#")[0];
        if (href.includes("?")) return activeHref === href;
        if (href.includes("#")) return activeHref === href;
        // Root workspace hubs ("/dashboard", "/admin", "/partner", "/worker") must match exact path
        // so Home is never double-highlighted when viewing sub-pages like AI Studio or Products.
        if (["/dashboard", "/admin", "/partner", "/worker"].includes(base)) {
            return pathname === base && !activeHref.includes("#") && !activeHref.includes("?");
        }
        return (pathname === base || pathname.startsWith(`${base}/`)) && !activeHref.includes("#") && !activeHref.includes("?");
    };

    const sidebar = (
        <aside className="flex h-full flex-col bg-[radial-gradient(circle_at_18%_0%,rgba(67,113,240,0.28),transparent_38%),linear-gradient(180deg,#111d2e,#0b1320)]">
            <div className="border-b border-white/10 p-5">
                <Link href="/" className="group flex items-center gap-3">
                    <BrandLogo size="compact" />
                </Link>
                <p className="mt-2 pl-[2.75rem] text-xs font-medium text-white/45">
                    {roleSubtitles[effectiveRole] || roleSubtitles.client}
                </p>
            </div>

            <nav className="flex-1 space-y-1.5 overflow-y-auto p-3">
                {navItems.map((item) => {
                    const Icon = item.icon;
                    const active = isActive(item.href);

                    return (
                        <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setMenuOpen(false)}
                            className={`group relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-200 ${
                                active
                                    ? "bg-[linear-gradient(135deg,rgba(43,99,240,0.32),rgba(56,189,248,0.16))] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_10px_24px_-12px_rgba(27,79,216,0.7)] ring-1 ring-blue-400/30"
                                    : "text-white/55 hover:bg-white/[0.07] hover:text-white"
                            }`}
                        >
                            {active ? (
                                <span className="absolute left-1 top-1/2 h-5 w-1 -translate-y-1/2 rounded-full bg-sky-400 shadow-[0_0_12px_rgba(56,189,248,0.9)]" />
                            ) : null}
                            <Icon className={`h-[18px] w-[18px] transition-transform duration-200 group-hover:scale-110 ${active ? "text-sky-300" : "text-white/45 group-hover:text-white/85"}`} />
                            <span className="truncate">{item.label}</span>
                        </Link>
                    );
                })}
            </nav>

            <div className="border-t border-white/10 p-3">
                <Link
                    href="/"
                    className="mb-1.5 flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-white/50 transition hover:bg-white/[0.07] hover:text-white"
                >
                    <Home className="h-[18px] w-[18px]" />
                    Marketing site
                </Link>
                <button
                    onClick={logout}
                    className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-white/50 transition hover:bg-white/[0.07] hover:text-white"
                >
                    <LogOut className="h-[18px] w-[18px]" />
                    Logout
                </button>
            </div>
        </aside>
    );

    return (
        <div className="min-h-screen bg-[var(--page)] text-[var(--ink)]">
            <div className="fixed inset-y-0 left-0 z-40 hidden w-60 border-r border-white/10 bg-[#0d1624] lg:block">
                {sidebar}
            </div>

            {menuOpen && (
                <div className="fixed inset-0 z-50 lg:hidden">
                    <button
                        type="button"
                        aria-label="Close sidebar"
                        onClick={() => setMenuOpen(false)}
                        className="absolute inset-0 bg-slate-950/50 backdrop-blur-md transition-opacity"
                    />
                    <div className="relative h-full w-72 max-w-[86vw] bg-[#0d1624] shadow-2xl">
                        {sidebar}
                    </div>
                </div>
            )}

            <div className="lg:pl-60">
                <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[color:var(--glass)] backdrop-blur-2xl">
                    <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-3 px-3.5 py-2.5 sm:px-6 sm:py-3.5 lg:px-8">
                        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                            <button
                                type="button"
                                onClick={() => setMenuOpen(true)}
                                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--white)] text-[var(--ink)] shadow-sm transition hover:border-[var(--accent)] hover:text-[var(--accent)] active:scale-95 lg:hidden"
                                aria-label="Open sidebar"
                            >
                                <Menu className="h-5 w-5" />
                            </button>
                            <div className="min-w-0">
                                <p className="hidden text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--accent)] sm:block">
                                    {eyebrow}
                                </p>
                                <h1 className="truncate text-base font-extrabold tracking-[-0.02em] text-[var(--ink)] sm:mt-0.5 sm:text-2xl">
                                    {title}
                                </h1>
                                {description ? <p className="mt-0.5 hidden max-w-2xl text-xs leading-5 text-[var(--mid)] sm:block sm:text-sm">{description}</p> : null}
                            </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
                            <button
                                type="button"
                                onClick={toggleTheme}
                                className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border)] bg-[var(--white)] text-[var(--ink)] shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-[var(--accent)] hover:text-[var(--accent)] active:scale-95"
                                aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
                                title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
                            >
                                {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                            </button>
                            <span className="badge badge-blue hidden rounded-full px-3 py-1 sm:inline-flex">
                                {roleLabels[effectiveRole] || roleLabels.client}
                            </span>
                            <div className="hidden text-right md:block">
                                <p className="text-[11px] font-medium text-[var(--muted)]">Signed in</p>
                                <p className="max-w-44 truncate text-sm font-semibold text-[var(--ink3)]">
                                    {email || `${BRAND.name} user`}
                                </p>
                            </div>
                            <button
                                onClick={logout}
                                className="btn btn-secondary hidden rounded-full px-4 sm:inline-flex"
                            >
                                Logout
                            </button>
                        </div>
                    </div>
                </header>

                <main className="mx-auto max-w-[1500px] px-3 pb-28 pt-3 sm:px-6 sm:pt-5 lg:px-8 lg:pb-16 lg:pt-7">
                    {role === "client" && trialInfo?.isTrial && !trialInfo?.trialExpired ? (
                        <section className="mb-3.5 flex items-center justify-between gap-2.5 rounded-2xl border border-blue-200/80 bg-[linear-gradient(135deg,var(--accent-light),var(--white))] px-3.5 py-2.5 shadow-sm sm:mb-5 sm:px-4 sm:py-3.5">
                            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-white shadow-sm sm:h-9 sm:w-9">
                                    <Clock3 className="h-4 w-4" />
                                </span>
                                <div className="min-w-0 text-xs sm:text-sm">
                                    <p className="truncate font-bold text-[var(--ink)]">
                                        7-Day Free Trial · {trialInfo.daysRemaining}d {trialInfo.hoursRemaining || 0}h left
                                    </p>
                                    <p className="hidden text-[var(--mid)] sm:block">
                                        7-day free access from registration. Contact ORVA Admin at {trialInfo?.adminContact?.phone || "+91 92813 07982"} to activate.
                                    </p>
                                </div>
                            </div>
                            <a
                                href={trialInfo?.adminContact?.whatsappUrl || "https://wa.me/919281307982"}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn-secondary btn-sm shrink-0 rounded-full px-3 text-xs"
                            >
                                Contact Admin
                            </a>
                        </section>
                    ) : null}

                    {children}
                    {notifications.length > 0 ? (
                        <section className="mt-6 hidden rounded-2xl border border-[rgba(27,79,216,0.18)] bg-[var(--accent-light)] p-5 shadow-sm sm:block">
                            <div className="mb-3 flex items-center gap-2 text-sm font-bold text-[var(--accent)]">
                                <Bell className="h-4 w-4" />
                                Recent updates
                            </div>
                            <div className="grid gap-2">
                                {notifications.map((item) => (
                                    <div key={item.id} className="rounded-xl border border-[var(--border)] bg-[var(--white)] px-4 py-3 text-sm text-[var(--mid)]">
                                        <span className="font-semibold text-[var(--ink)]">{item.title}</span>
                                        {item.message ? <span> - {item.message}</span> : null}
                                    </div>
                                ))}
                            </div>
                        </section>
                    ) : null}

                    <footer className="mt-10 hidden rounded-2xl bg-[#0f1923] px-5 py-4 text-white shadow-lg sm:block">
                        <FooterCreditBar />
                    </footer>
                </main>
            </div>

            <div className="hidden lg:block">
                <LiquidQuickDock role={role} />
            </div>

            {!keyboardOpen ? (
                <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-2 pb-[calc(env(safe-area-inset-bottom)+0.55rem)] lg:hidden">
                    <nav
                        aria-label="Mobile workspace navigation"
                        className={`liquid-dock pointer-events-auto mx-auto grid max-w-md gap-0.5 rounded-[1.4rem] p-1 ${
                            mobileNavItems.length === 4
                                ? "grid-cols-4"
                                : mobileNavItems.length === 6
                                    ? "grid-cols-6"
                                    : "grid-cols-5"
                        }`}
                    >
                        {mobileNavItems.map((item) => {
                            const Icon = item.icon;
                            const active = isActive(item.href);
                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    className={`relative flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1.5 text-[9.5px] font-bold leading-tight tracking-tight transition-all duration-200 active:scale-95 ${
                                        active
                                            ? "bg-[linear-gradient(135deg,#1b4fd8,#3b72f6)] text-white shadow-[0_8px_18px_-6px_rgba(27,79,216,0.55),inset_0_1px_0_rgba(255,255,255,0.38)]"
                                            : "text-[var(--mid)] hover:bg-[var(--surface)] hover:text-[var(--ink)]"
                                    }`}
                                >
                                    <Icon className="h-[17px] w-[17px] shrink-0" />
                                    <span className="max-w-full truncate">
                                        {item.mobileLabel || item.label.replace(" Products", "").replace(" Studio", "")}
                                    </span>
                                </Link>
                            );
                        })}
                    </nav>
                </div>
            ) : null}
        </div>
    );
}
