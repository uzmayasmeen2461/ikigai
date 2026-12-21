"use client";

import { supabase } from "../app/lib/supabase";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { dashboardForRole, getUserRole } from "../app/lib/authRouting";
import { BRAND } from "../config/branding";
import { BrandLogo } from "./BrandLogo";

const navItems = [
    { label: "Home", href: "/", match: "/" },
    { label: "Services", href: "/services", match: "/services" },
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

        const { data: listener } = supabase.auth.onAuthStateChange(
            (_, session) => {
                const currentUser = session?.user || null;
                setUser(currentUser);
                loadUserRole(currentUser);
            }
        );

        return () => listener.subscription.unsubscribe();
    }, []);

    useEffect(() => {
        const handleScroll = () => {
            setScrolled(window.scrollY > 8);
        };

        handleScroll();
        window.addEventListener("scroll", handleScroll);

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
        return pathname === item.match || (item.match === "/partners" && pathname === "/workers");
    };

    const navLinkClass = (item) => {
        const active = isActive(item);
        return [
            "rounded-full px-4 py-2 text-sm font-medium transition-all duration-200",
            active
                ? "bg-white/14 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]"
                : item.primary
                    ? "text-white/80 hover:bg-white/10 hover:text-white"
                    : "text-white/60 hover:bg-white/10 hover:text-white",
            item.subtle && !active ? "lg:text-white/45" : "",
        ].join(" ");
    };

    const closeMenu = () => setMenuOpen(false);

    const renderAuthActions = (mobile = false) => (
        <div className={mobile ? "grid gap-2.5" : "hidden items-center gap-2.5 lg:flex"}>
            {user ? (
                <>
                    <span className="hidden max-w-48 truncate text-sm text-white/55 xl:block">
                        {user.email}
                    </span>
                    <Link
                        href={dashboardPath}
                        onClick={closeMenu}
                        className="btn-liquid min-h-10 justify-center px-5 py-2 text-sm"
                    >
                        Dashboard
                    </Link>
                    <button
                        onClick={logout}
                        className="cursor-pointer rounded-full border border-white/15 bg-white/[0.06] px-4 py-2 text-sm font-medium text-white/80 transition duration-200 hover:border-white/35 hover:bg-white/12 hover:text-white"
                    >
                        Logout
                    </button>
                </>
            ) : (
                <>
                    <Link
                        href="/auth"
                        onClick={closeMenu}
                        className="rounded-full border border-white/15 bg-white/[0.06] px-5 py-2 text-sm font-medium text-white/85 transition duration-200 hover:border-white/35 hover:bg-white/12 hover:text-white"
                    >
                        Login
                    </Link>
                    <Link
                        href="/auth"
                        onClick={closeMenu}
                        className="btn-liquid min-h-10 justify-center px-5 py-2 text-sm"
                    >
                        Get started
                    </Link>
                </>
            )}
        </div>
    );

    return (
        <header
            className={`sticky top-0 z-50 border-b transition-all duration-300 backdrop-blur-2xl ${
                scrolled
                    ? "border-white/12 bg-[#0d1624]/88 shadow-[0_14px_38px_rgba(4,10,20,0.38)]"
                    : "border-white/[0.06] bg-[#0f1923]/95"
            }`}
        >
            <div className="mx-auto max-w-[1440px] px-4 sm:px-8">
                <div className="flex h-16 items-center justify-between gap-4">
                    <Link
                        href="/"
                        onClick={closeMenu}
                        className="group inline-flex items-center gap-3 pr-3 transition"
                        aria-label={`${BRAND.name} home`}
                    >
                        <BrandLogo size="compact" />
                    </Link>

                    <nav className="hidden items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] p-1 lg:flex">
                        {navItems.map((item) => (
                            <Link key={item.href} href={item.href} className={navLinkClass(item)}>
                                {item.label}
                            </Link>
                        ))}
                    </nav>

                    <div className="flex items-center gap-2">
                        {renderAuthActions()}
                        <button
                            type="button"
                            onClick={() => setMenuOpen((open) => !open)}
                            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-white/85 transition duration-200 hover:border-white/35 hover:bg-white/12 hover:text-white active:scale-95 lg:hidden"
                            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
                            aria-expanded={menuOpen}
                        >
                            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
                        </button>
                    </div>
                </div>

                {menuOpen && (
                    <div className="animate-[dock-rise_220ms_cubic-bezier(0.22,1,0.36,1)_both] pb-4 lg:hidden">
                        <div className="rounded-2xl border border-white/12 bg-[#122033]/95 p-3 shadow-2xl shadow-slate-950/40 backdrop-blur-2xl">
                            <nav className="grid gap-1">
                                {navItems.map((item) => (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        onClick={closeMenu}
                                        className={[
                                            "rounded-xl px-4 py-3 text-sm font-medium transition duration-150",
                                            isActive(item)
                                                ? "bg-white/12 text-white"
                                                : item.primary
                                                    ? "text-white/80 hover:bg-white/10 hover:text-white"
                                                    : "text-white/60 hover:bg-white/10 hover:text-white",
                                        ].join(" ")}
                                    >
                                        {item.label}
                                    </Link>
                                ))}
                            </nav>

                            <div className="mt-3 border-t border-white/10 pt-3">
                                {renderAuthActions(true)}
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </header>
    );
}
