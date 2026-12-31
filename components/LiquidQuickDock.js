"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
    BookOpenCheck,
    Camera,
    ClipboardList,
    Film,
    Layers,
    LayoutDashboard,
    MessageSquareText,
    Package,
    Plus,
    Send,
    ShieldCheck,
    Smartphone,
    Sparkles,
    UsersRound,
    Wand2,
    Wrench,
    X,
} from "lucide-react";

const roleActions = {
    client: [
        {
            label: "AI Prompt Studio",
            hint: "Flyers & animated Reels",
            href: "/dashboard/prompt-studio",
            icon: Wand2,
            tone: "from-blue-600 to-cyan-500",
        },
        {
            label: "Upload Photos",
            hint: "AI inventory",
            href: "/dashboard/upload-inventory/photos",
            icon: Camera,
            tone: "from-blue-600 to-sky-500",
        },
        {
            label: "Reel Studio",
            hint: "3-step video reel",
            href: "/dashboard/reel-studio",
            icon: Film,
            tone: "from-violet-600 to-indigo-500",
        },
        {
            label: "Carousel Studio",
            hint: "IG & FB slides",
            href: "/dashboard/carousel-studio",
            icon: Layers,
            tone: "from-indigo-600 to-blue-500",
        },
        {
            label: "Story Studio",
            hint: "9:16 stories",
            href: "/dashboard/story-studio",
            icon: Smartphone,
            tone: "from-emerald-600 to-teal-500",
        },
        {
            label: "Quick Post",
            hint: "Single photo post",
            href: "/dashboard/create-post",
            icon: Sparkles,
            tone: "from-sky-600 to-cyan-500",
        },
    ],
    partner: [
        {
            label: "My Tasks & UPI",
            hint: "Track work & payouts",
            href: "/partner/tasks",
            icon: LayoutDashboard,
            tone: "from-blue-600 to-sky-500",
        },
        {
            label: "Learning Hub",
            hint: "PDF guides & SOPs",
            href: "/partner/training",
            icon: BookOpenCheck,
            tone: "from-indigo-600 to-blue-500",
        },
        {
            label: "Product Studio",
            hint: "Clean & match",
            href: "/partner/tools/product-studio",
            icon: Sparkles,
            tone: "from-emerald-600 to-teal-500",
        },
        {
            label: "All Tools",
            hint: "Setup assistants",
            href: "/partner/tools",
            icon: Wrench,
            tone: "from-slate-700 to-slate-600",
        },
    ],
    admin: [
        {
            label: "Operations",
            hint: "Orders & queue",
            href: "/admin/orders",
            icon: LayoutDashboard,
            tone: "from-blue-600 to-sky-500",
        },
        {
            label: "Client Trials",
            hint: "7-day access control",
            href: "/admin/trials",
            icon: ShieldCheck,
            tone: "from-emerald-600 to-teal-500",
        },
        {
            label: "Learning PDFs",
            hint: "Upload worker guides",
            href: "/admin/learning",
            icon: BookOpenCheck,
            tone: "from-indigo-600 to-blue-500",
        },
        {
            label: "Social Exports",
            hint: "Publish logs",
            href: "/admin/social-exports",
            icon: Send,
            tone: "from-violet-600 to-indigo-500",
        },
    ],
};

export function LiquidQuickDock({ role = "client" }) {
    const [open, setOpen] = useState(false);
    const containerRef = useRef(null);
    const actions = roleActions[role] || roleActions.client;

    useEffect(() => {
        if (!open) return undefined;

        const handlePointerDown = (event) => {
            if (containerRef.current && !containerRef.current.contains(event.target)) {
                setOpen(false);
            }
        };

        const handleKeyDown = (event) => {
            if (event.key === "Escape") setOpen(false);
        };

        document.addEventListener("pointerdown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("pointerdown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [open]);

    return (
        <div
            ref={containerRef}
            className="fixed bottom-[calc(env(safe-area-inset-bottom)+5.6rem)] right-4 z-40 flex flex-col items-end gap-2.5 lg:bottom-7 lg:right-7"
        >
            {open && (
                <div
                    className="flex flex-col items-end gap-2 pb-1"
                    role="menu"
                    aria-label="Quick actions"
                >
                    {actions.map((item, index) => {
                        const Icon = item.icon;
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                role="menuitem"
                                onClick={() => setOpen(false)}
                                style={{ animationDelay: `${(actions.length - 1 - index) * 45}ms` }}
                                className="liquid-fab-item group"
                            >
                                <span
                                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${item.tone} text-white shadow-md transition-transform duration-300 group-hover:scale-110`}
                                >
                                    <Icon className="h-4 w-4" />
                                </span>
                                <span className="text-left leading-tight">
                                    <span className="block text-sm font-bold text-[var(--ink)]">{item.label}</span>
                                    <span className="block text-[11px] font-medium text-[var(--mid)]">{item.hint}</span>
                                </span>
                            </Link>
                        );
                    })}
                </div>
            )}

            <button
                type="button"
                onClick={() => setOpen((value) => !value)}
                aria-expanded={open}
                aria-label={open ? "Close quick actions" : "Open quick actions"}
                className="liquid-fab h-14 px-4 sm:px-5"
            >
                <span
                    className={`flex h-6 w-6 items-center justify-center transition-transform duration-300 ease-out ${
                        open ? "rotate-90" : "rotate-0"
                    }`}
                >
                    {open ? <X className="h-5 w-5" /> : <Plus className="h-5 w-5" />}
                </span>
                <span className="ml-1.5 hidden text-sm font-bold tracking-tight sm:inline">
                    {open ? "Close" : role === "client" ? "Quick Create" : "Quick Jump"}
                </span>
            </button>
        </div>
    );
}
