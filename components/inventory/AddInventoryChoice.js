"use client";

import Link from "next/link";
import {
    ArrowRight,
    Camera,
    Film,
    ImageIcon,
    Layers,
    Megaphone,
    Package,
    Plus,
    Send,
    Smartphone,
    Sparkles,
} from "lucide-react";
import { AuthGate } from "../AuthGate";
import { DashboardShell } from "../DashboardShell";
import { SectionHeading, VisualActionCard } from "../DashboardUI";

const creativeStudios = [
    {
        title: "Reel Studio",
        badge: "3-Step Wizard",
        description: "Pick product photos or upload a video, add a template + music, and publish Reels to Instagram & Facebook.",
        href: "/dashboard/reel-studio",
        icon: Film,
        gradient: "from-blue-600 to-indigo-600",
    },
    {
        title: "Carousel Studio",
        badge: "2–10 Slides",
        description: "Select uploaded products or photos, preview swipeable slides, and export Carousel to Instagram & Facebook.",
        href: "/dashboard/carousel-studio",
        icon: Layers,
        gradient: "from-indigo-600 to-sky-500",
    },
    {
        title: "Story Studio",
        badge: "9:16 Vertical",
        description: "Turn any product into a stylish Story with price & offer stickers and publish to Instagram & Facebook Stories.",
        href: "/dashboard/story-studio",
        icon: Smartphone,
        gradient: "from-emerald-600 to-teal-500",
    },
    {
        title: "Quick Photo Post",
        badge: "1-Tap Post",
        description: "Pick one photo from your phone, add an optional caption, and publish or schedule immediately.",
        href: "/dashboard/create-post",
        icon: Plus,
        gradient: "from-slate-800 to-slate-700",
    },
];

export function AddInventoryChoice() {
    const options = [
        {
            title: "Upload product photos",
            description: "Snap or pick product photos from your phone, add prices, and ORVA generates your AI inventory list ready for review.",
            href: "/dashboard/upload-inventory/photos",
            icon: Camera,
            cta: "Upload Photos + Prices",
            visual: "photo",
            primary: true,
        },
        {
            title: "Upload marketing images",
            description: "Upload brand, offer, or service images. ORVA helps create captions, hashtags, and CTAs for Instagram and Facebook.",
            href: "/dashboard/upload-inventory/content",
            icon: Megaphone,
            cta: "Create Content Posts",
            visual: "content",
        },
    ];

    return (
        <AuthGate allowedRoles="client">
            <DashboardShell
                role="client"
                eyebrow="Business Workspace"
                title="Upload & sell from your phone"
                description="Turn product photos into an AI-generated inventory list and publish Reels, Carousels & Stories to Instagram & Facebook."
            >
                <section className="dashboard-panel relative mb-6 overflow-hidden p-5 sm:p-6">
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-blue-500/10 blur-3xl"
                    />
                    <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        <div>
                            <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-light)] px-3 py-1 text-xs font-bold text-[var(--accent)]">
                                <Sparkles className="h-3.5 w-3.5" />
                                Fast Mobile Flow
                            </div>
                            <h2 className="mt-2.5 text-xl font-bold tracking-[-0.02em] text-[var(--ink)] sm:text-2xl">
                                What would you like to do right now?
                            </h2>
                        </div>
                        <div className="flex flex-wrap gap-2.5">
                            <Link href="/dashboard/upload-inventory/photos" className="btn-liquid">
                                <Camera className="h-4 w-4" />
                                Upload Photos
                                <ArrowRight className="h-4 w-4" />
                            </Link>
                            <Link href="/dashboard/products" className="btn-secondary rounded-full">
                                <Package className="h-4 w-4" />
                                AI Inventory
                            </Link>
                            <Link href="/dashboard/connections" className="btn-secondary rounded-full">
                                <Send className="h-4 w-4" />
                                Connect IG &amp; FB
                            </Link>
                        </div>
                    </div>
                </section>

                {/* Creative Studios Launcher: Reels, Carousels, Stories & Quick Post */}
                <section className="dashboard-panel mb-6 p-5 sm:p-6">
                    <SectionHeading
                        eyebrow="Publish to Instagram & Facebook"
                        icon={Sparkles}
                        title="Create Reels, Carousels & Stories in a few taps"
                        description="Use products you already uploaded or pick new photos from your phone — designed for mobile, tablet, and laptop."
                    />
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        {creativeStudios.map((studio) => {
                            const Icon = studio.icon;
                            return (
                                <Link
                                    key={studio.href}
                                    href={studio.href}
                                    className="interactive-tile group flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--white)] p-5"
                                >
                                    <div>
                                        <div className="flex items-center justify-between gap-2">
                                            <span className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${studio.gradient} text-white shadow-md transition-transform duration-300 group-hover:scale-105`}>
                                                <Icon className="h-6 w-6" />
                                            </span>
                                            <span className="dashboard-badge badge-blue">{studio.badge}</span>
                                        </div>
                                        <h3 className="mt-4 text-lg font-bold text-[var(--ink)]">{studio.title}</h3>
                                        <p className="mt-1.5 text-sm leading-6 text-[var(--mid)]">{studio.description}</p>
                                    </div>
                                    <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-[var(--accent)]">
                                        Open {studio.title}
                                        <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                                    </span>
                                </Link>
                            );
                        })}
                    </div>
                </section>

                <section className="dashboard-panel p-5 sm:p-6">
                    <SectionHeading
                        eyebrow="Step 01 · Build Inventory"
                        icon={ImageIcon}
                        title="Choose how you want to upload"
                        description="Start with product photos for AI inventory generation, or upload promotional visuals for instant social posts."
                    />
                    <div className="grid gap-5 md:grid-cols-2">
                        {options.map((option) => (
                            <VisualActionCard
                                key={option.href}
                                title={option.title}
                                description={option.description}
                                action={option.cta}
                                href={option.href}
                                icon={option.icon}
                                primary={option.primary}
                                visual={option.visual}
                            />
                        ))}
                    </div>
                </section>
            </DashboardShell>
        </AuthGate>
    );
}
