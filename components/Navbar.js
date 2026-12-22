"use client";

import { supabase } from "../app/lib/supabase";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowRight, Menu, X } from "lucide-react";
import { dashboardForRole, getUserRole } from "../app/lib/authRouting";
import { BRAND } from "../config/branding";
import { BrandLogo } from "./BrandLogo";

const navItems = [
    { label: "Home", href: "/", match: "/" },
    { label: "AI Teammates", href: "/#ai-teammates", match: "/#ai-teammates" },
    { label: "Videos", href: "/#videos", match: "/#videos" },
    { label: "Pricing", href: "/pricing", match: "/pricing" },
    { label: "Download App", href: "/download", match: "/download" },
];

export default function Navbar() {
    const router = useRouter();
    const pathname = usePathname();
    const [user, setUser] = useState(null);
    const [role, setRole] = useState(null);
    const [scrolled, setScrolled] = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);

    const isLightHero = pathname === "/";

    const loadUserRole = async (currentUser) => {
        if (!currentUser) {
            setRole(null);
            return;
        }
        const nextRole = await getUserRole(currentUser.id);
        setRole(nextRole);
    };

    useEffect(() => {
        supabase.auth.getUser().then(({ data }) => {
            setUser(data.user);
            loadUserRole(data.user);
        });

        const { data: listener } = supabase.auth.onAuthStateChange((_, session) => {
            const currentUser = session?.user || null;
            setUser(currentUser);
            loadUserRole(currentUser);
        });

        return () => listener.subscription.unsubscribe();
    }, []);

    useEffect(() => {
        const handleScroll = () => {
            setScrolled(window.scrollY > 24);
        };
        handleScroll();
        window.addEventListener("scroll", handleScroll, { passive: true });
        return () => window.removeEventListener("scroll", handleScroll);
    }, []);

    const logout = async () => {
        await supabase.auth.signOut();
        setUser(null);
        setRole(null);
        setMenuOpen(false);
        router.push("/auth");
    };

    const dashboardPath = dashboardForRole(role);

    const isActive = (item) => {
        if (item.match === "/") return pathname === "/";
        return pathname === item.match;
    };

    const closeMenu = () => setMenuOpen(false);

    const linkClass = (item) => {
        const active = isActive(item);
        if (isLightHero) {
            return [
                "rounded-full px-4 py-2 text-sm font-medium transition-all duration-200",
                active
                    ? "bg-slate-900/8 text-slate-950 font-semibold"
                    : "text-slate-600 hover:bg-slate-900/5 hover:text-slate-950",
            ].join(" ");
        }
        return [
            "rounded-full px-4 py-2 text-sm font-medium transition-all duration-200",
            active
                ? "bg-white/14 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]"
                : "text-white/65 hover:bg-white/10 hover:text-white",
        ].join(" ");
    };

    const renderAuthActions = (mobile = false) => (
        <div className={mobile ? "grid gap-2.5" : "hidden items-center gap-2.5 lg:flex"}>
            {user ? (
                <>
                    <span
                        className={`hidden max-w-44 truncate text-xs font-medium xl:block ${
                            isLightHero ? "text-slate-500" : "text-white/55"
                        }`}
                    >
                        {user.email}
                    </span>
                    <Link
                        href={dashboardPath}
                        onClick={closeMenu}
                        className="orva-liquid-pill-btn inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full px-5 py-2 text-sm font-bold"
                    >
                        Dashboard
                        <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                    <button
                        onClick={logout}
                        className={`cursor-pointer rounded-full border px-4 py-2 text-sm font-medium transition duration-200 ${
                            isLightHero
                                ? "border-slate-200 bg-white/80 text-slate-700 hover:border-slate-300 hover:bg-white"
                                : "border-white/15 bg-white/[0.06] text-white/80 hover:border-white/35 hover:bg-white/12 hover:text-white"
                        }`}
                    >
                        Logout
                    </button>
                </>
            ) : (
                <>
                    <Link
                        href="/auth"
                        onClick={closeMenu}
                        className={`rounded-full px-4 py-2 text-sm font-semibold transition duration-200 ${
                            isLightHero
                                ? "text-slate-700 hover:bg-slate-900/5 hover:text-slate-950"
                                : "border border-white/15 bg-white/[0.06] text-white/85 hover:border-white/35 hover:bg-white/12 hover:text-white"
                        }`}
                    >
                        Login
                    </Link>
                    <Link
                        href="/auth"
                        onClick={closeMenu}
                        className="orva-liquid-pill-btn inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full px-5 py-2 text-sm font-bold"
                    >
                        Start Free
                        <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                </>
            )}
        </div>
    );

    return (
        <header
            className={`sticky top-0 z-50 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isLightHero ? "orva-nav-light" : ""
            } ${scrolled ? "px-3 pt-3 sm:px-6" : "px-0 pt-0"}`}
        >
            <div
                className={`mx-auto transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    scrolled
                        ? isLightHero
                            ? "orva-nav-pill-bg max-w-5xl rounded-full border border-slate-200/90 bg-white/92 px-4 shadow-[0_18px_46px_-14px_rgba(15,25,35,0.2)] backdrop-blur-2xl sm:px-6"
                            : "max-w-5xl rounded-full border border-white/15 bg-[#0c1626]/88 px-4 shadow-[0_18px_46px_-14px_rgba(0,0,0,0.48)] backdrop-blur-2xl sm:px-6"
                        : isLightHero
                            ? "orva-nav-pill-bg max-w-full border-b border-slate-200/80 bg-[#F7F9FC]/95 px-4 backdrop-blur-xl sm:px-8"
                            : "max-w-full border-b border-white/[0.06] bg-[#0f1923]/95 px-4 backdrop-blur-2xl sm:px-8"
                }`}
            >
                <div className="mx-auto flex h-16 max-w-[1380px] items-center justify-between gap-4">
                    <Link
                        href="/"
                        onClick={closeMenu}
                        className="group inline-flex items-center gap-2.5 pr-2 transition"
                        aria-label={`${BRAND.name} home`}
                    >
                        <BrandLogo size="compact" tone={isLightHero ? "light" : "dark"} />
                    </Link>

                    <nav
                        className={`hidden items-center gap-1 rounded-full p-1 lg:flex ${
                            isLightHero
                                ? "border border-slate-200/80 bg-white/70 shadow-xs"
                                : "border border-white/10 bg-white/[0.04]"
                        }`}
                    >
                        {navItems.map((item) => (
                            <Link key={item.href} href={item.href} className={linkClass(item)}>
                                {item.label}
                            </Link>
                        ))}
                    </nav>

                    <div className="flex items-center gap-2">
                        {renderAuthActions()}
                        <button
                            type="button"
                            onClick={() => setMenuOpen((open) => !open)}
                            className={`inline-flex h-10 w-10 items-center justify-center rounded-full border transition duration-200 active:scale-95 lg:hidden ${
                                isLightHero
                                    ? "border-slate-200 bg-white/80 text-slate-800 hover:bg-white"
                                    : "border-white/15 bg-white/[0.06] text-white/85 hover:bg-white/12"
                            }`}
                            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
                            aria-expanded={menuOpen}
                        >
                            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
                        </button>
                    </div>
                </div>

                {menuOpen && (
                    <div className="animate-[dock-rise_220ms_cubic-bezier(0.22,1,0.36,1)_both] pb-4 lg:hidden">
                        <div
                            className={`rounded-2xl border p-3 shadow-2xl backdrop-blur-2xl ${
                                isLightHero
                                    ? "border-slate-200 bg-white/95 text-slate-900"
                                    : "border-white/12 bg-[#122033]/95 text-white"
                            }`}
                        >
                            <nav className="grid gap-1">
                                {navItems.map((item) => (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        onClick={closeMenu}
                                        className={`rounded-xl px-4 py-3 text-sm font-semibold transition duration-150 ${
                                            isLightHero
                                                ? isActive(item)
                                                    ? "bg-blue-50 text-blue-700"
                                                    : "text-slate-700 hover:bg-slate-100"
                                                : isActive(item)
                                                    ? "bg-white/12 text-white"
                                                    : "text-white/75 hover:bg-white/10"
                                        }`}
                                    >
                                        {item.label}
                                    </Link>
                                ))}
                            </nav>

                            <div
                                className={`mt-3 border-t pt-3 ${
                                    isLightHero ? "border-slate-200" : "border-white/10"
                                }`}
                            >
                                {renderAuthActions(true)}
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </header>
    );
}
