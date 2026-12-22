"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
    ArrowRight,
    BellRing,
    BrainCircuit,
    Briefcase,
    CalendarClock,
    Camera,
    CheckCircle2,
    ChevronDown,
    Film,
    FileSpreadsheet,
    Megaphone,
    MessageCircle,
    MessageSquareHeart,
    Play,
    Send,
    Smartphone,
    Sparkles,
    Star,
    TrendingUp,
    UserCheck,
    Zap,
} from "lucide-react";
import { OrvaCosmicGlacierBackdrop } from "./OrvaCosmicGlacierBackdrop";
import { buildAdminWhatsAppPurchaseUrl } from "../app/lib/planCatalog";

const rotatingOutcomes = [
    "customers",
    "daily orders",
    "Instagram reach",
    "WhatsApp leads",
    "repeat sales",
];

const brainPrompts = [
    {
        id: "reels",
        label: "Turn 6 product photos into 7 days of Reels",
        tag: "Reels & Carousel Studio",
        response:
            "Generated 4 Sketch-to-Fill Reels + 3 Carousels from your latest catalog photos, matched trending audio, and queued them at peak 7:30 PM slots for IG & FB.",
        metric: "+3.4x organic reach",
    },
    {
        id: "ads",
        label: "Create a high-converting Meta Ad for my festive offer",
        tag: "Magic Ads Studio",
        response:
            "Built 3 ad hooks (English + Hinglish), local 10km showroom targeting, ₹500/day budget split, and instant WhatsApp Click-to-Chat CTA ready to launch.",
        metric: "3 ad angles ready in 8s",
    },
    {
        id: "whatsapp",
        label: "Follow up on overdue bills & uncollected orders",
        tag: "Business Pro & WhatsApp CRM",
        response:
            "Found 4 overdue invoices (₹28,450 total) and 2 repaired machines awaiting pickup. Drafted polite 1-tap WhatsApp reminders with invoice totals.",
        metric: "₹28,450 queued for recovery",
    },
    {
        id: "replies",
        label: "Reply to 12 Instagram DMs & Google Reviews",
        tag: "Social & Review Responder",
        response:
            "Drafted warm, on-brand replies for 9 price inquiries (with product links) and 3 Google Reviews — waiting for your 1-tap approval.",
        metric: "0 missed inquiries",
    },
];

const liveAgentsTable = [
    {
        name: "ORVA Marketing Brain",
        role: "Unified catalog, Tally & sales intelligence",
        schedule: "Always active · Live sync",
        status: "Active",
        badge: "3 insights",
        color: "from-blue-600 to-cyan-500",
    },
    {
        name: "Magic Ads Studio",
        role: "Meta & Google ad creatives, hooks & targeting",
        schedule: "On demand · Campaign watch",
        status: "Active",
        badge: "Ready",
        color: "from-indigo-600 to-violet-500",
    },
    {
        name: "Reels & Content Studio",
        role: "Product photos → Reels, Carousels & Stories",
        schedule: "Daily · 7:30 PM IST",
        status: "Active",
        badge: "7 scheduled",
        color: "from-sky-500 to-blue-600",
    },
    {
        name: "Social & Review Responder",
        role: "Instant replies for IG DMs, comments & reviews",
        schedule: "24/7 · Human approval",
        status: "Active",
        badge: "New replies",
        color: "from-emerald-500 to-teal-600",
    },
    {
        name: "Business Pro & WhatsApp CRM",
        role: "Margin + GST billing, quotes & pickup alerts",
        schedule: "Daily · 10:00 AM IST",
        status: "Active",
        badge: "4 reminders",
        color: "from-slate-800 to-blue-900",
    },
];

const teammateAccordion = [
    {
        id: "ads",
        title: "Magic Ads Studio",
        short: "Ads Agent",
        eyebrow: "Meta & Google Ads",
        icon: Megaphone,
        gradient: "from-[#1b4fd8] via-[#2563eb] to-[#38bdf8]",
        softBg: "bg-blue-50",
        accentText: "text-blue-700",
        headline: "Launch scroll-stopping ads without learning Ads Manager.",
        detail:
            "Pick any product from your ORVA catalog and get 3 high-converting ad hooks, English/Hinglish ad copy, local audience targeting, and smart daily budget plans in one click.",
        bullets: [
            "3 ad angles & headlines per product",
            "Local city/radius & interest targeting",
            "Ready for Meta Click-to-WhatsApp & Google Search",
        ],
        cta: "Try Magic Ads Studio",
        href: "/dashboard/ai-teammates?tab=ads",
    },
    {
        id: "reels",
        title: "Reels & Content Studio",
        short: "Reels Studio",
        eyebrow: "IG & FB Auto-Posting",
        icon: Film,
        gradient: "from-[#0284c7] via-[#0ea5e9] to-[#22d3ee]",
        softBg: "bg-sky-50",
        accentText: "text-sky-700",
        headline: "Turn phone photos into viral Reels, Carousels & Stories.",
        detail:
            "Snap photos on your phone or dump raw videos — ORVA crops, styles with smooth templates & music, writes captions, and auto-publishes to Instagram & Facebook on schedule.",
        bullets: [
            "Sketch-to-Fill, Studio Float & Beat Drop reels",
            "Upload any video format or photo batch",
            "24/7 automated IG & FB calendar pipeline",
        ],
        cta: "Open Reel Studio",
        href: "/dashboard/reel-studio",
    },
    {
        id: "brain",
        title: "ORVA Marketing Brain",
        short: "ORVA Brain",
        eyebrow: "Unified Business Memory",
        icon: BrainCircuit,
        gradient: "from-[#4338ca] via-[#4f46e5] to-[#6366f1]",
        softBg: "bg-indigo-50",
        accentText: "text-indigo-700",
        headline: "One live brain across your inventory, socials & sales.",
        detail:
            "Upload your Tally/Excel sheet or snap shelf photos — AI automatically maps photos to products and answers growth questions using your real prices, stock, and margins.",
        bullets: [
            "AI Vision auto-maps random phone photos to Excel rows",
            "Ask what to promote this weekend",
            "Universal catalog synced across every studio",
        ],
        cta: "Ask ORVA Brain",
        href: "/dashboard/ai-teammates?tab=brain",
    },
    {
        id: "responder",
        title: "Social & Review Responder",
        short: "DM & Reviews",
        eyebrow: "24/7 Customer Replies",
        icon: MessageSquareHeart,
        gradient: "from-[#059669] via-[#10b981] to-[#34d399]",
        softBg: "bg-emerald-50",
        accentText: "text-emerald-700",
        headline: "Turn every DM, comment & review into a loyal buyer.",
        detail:
            "Paste any customer question, price inquiry, or tricky Google review — ORVA drafts polite, sales-closing replies in English or Hinglish so you approve and send in 2 seconds.",
        bullets: [
            "Handles Instagram DMs, FB comments & Google reviews",
            "Choose Warm, Professional, or Sales Closer tone",
            "1-tap copy or direct WhatsApp reply",
        ],
        cta: "Open Reply Agent",
        href: "/dashboard/ai-teammates?tab=replies",
    },
    {
        id: "business-pro",
        title: "Business Pro & WhatsApp CRM",
        short: "Business Pro",
        eyebrow: "Billing & Follow-Ups",
        icon: Briefcase,
        gradient: "from-[#0f172a] via-[#1e3a8a] to-[#1d4ed8]",
        softBg: "bg-slate-100",
        accentText: "text-slate-900",
        headline: "Margin + GST billing and WhatsApp alerts in one workspace.",
        detail:
            "Built for showrooms, travel agencies, boutiques & service centers: per-item profit margin %, split GST invoices, Estimates/Proforma quotes, Tally sync, and automated WhatsApp follow-ups.",
        bullets: [
            "Per-product margin % + live net profit tracker",
            "Estimates, Quotations, Proforma & Tax Invoices",
            "1-tap WhatsApp overdue bill & pickup alerts",
        ],
        cta: "Explore Business Pro",
        href: "#pricing",
    },
];

const impactTabs = [
    {
        id: "time",
        label: "Save 15+ hrs/week",
        beforeTitle: "Before ORVA: 4 apps & late nights",
        beforeItems: [
            "Manually editing product photos & writing captions every night",
            "Switching between Tally, WhatsApp, Canva, and Meta Business Suite",
            "Forgetting to post on Instagram for weeks during busy shop hours",
        ],
        afterTitle: "With ORVA: 10 minutes once a week",
        afterItems: [
            "Upload photos or Tally sheet once — universal catalog auto-syncs",
            "Schedule 7 days of Reels, Carousels & Posts in a single sitting",
            "AI drafts ads, replies & WhatsApp reminders — you just tap Approve",
        ],
        statValue: "15+ hrs",
        statLabel: "saved every single week",
        phoneBadge: "Reels & Content Studio",
        phoneMsg: "7 Instagram & Facebook posts are ready for this week's festive campaign. Approve & auto-publish?",
        phoneAction: "Approve & Schedule All",
    },
    {
        id: "money",
        label: "Stop Wasting Spend",
        beforeTitle: "Before ORVA: Costly agencies & guesswork",
        beforeItems: [
            "Paying ₹25,000–₹40,000/month to agencies for generic templates",
            "Boosting random posts without clear hooks, targeting, or CTA",
            "Losing track of profit margin % after discounts & split GST",
        ],
        afterTitle: "With ORVA: Smarter ads & clear profit",
        afterItems: [
            "Magic Ads Studio crafts targeted Meta & Google angles from your real catalog",
            "Know your exact net profit on every quote and invoice before sending",
            "Replace 3–4 separate marketing, CRM & billing tools with one OS",
        ],
        statValue: "₹30,000+",
        statLabel: "saved monthly vs. multiple tools & agencies",
        phoneBadge: "Magic Ads Studio",
        phoneMsg: "Created 3 Click-to-WhatsApp ad angles for your Top 3 Best-Sellers (₹500/day local showroom radius).",
        phoneAction: "Copy Ad Kit & Launch",
    },
    {
        id: "leads",
        label: "Win More Customers",
        beforeTitle: "Before ORVA: Missed DMs & unpaid bills",
        beforeItems: [
            "Customer DMs and comments sitting unanswered for 12+ hours",
            "Repaired items or ready orders sitting uncollected at the shop",
            "Awkwardly chasing overdue payments without a clean reminder system",
        ],
        afterTitle: "With ORVA: Instant response & steady cashflow",
        afterItems: [
            "AI replies to Instagram DMs, WhatsApp inquiries & Google reviews in seconds",
            "1-tap WhatsApp alerts when an order or repaired machine is ready for pickup",
            "Polite automated payment follow-ups with clear balance due",
        ],
        statValue: "3.2×",
        statLabel: "faster response & repeat customer follow-up",
        phoneBadge: "Business Pro CRM",
        phoneMsg: "Ramesh Kulkarni's invoice #INV-0042 (₹4,990) is due today. Send polite WhatsApp reminder with PDF?",
        phoneAction: "Send on WhatsApp",
    },
];

const homePricingPlans = [
    {
        slug: "initial-setup",
        name: "Registration & Setup",
        price: "₹1,999",
        period: "one-time",
        badge: "One-Time Setup",
        description: "One-time onboarding where our team sets up your workspace, catalog, and connected Instagram & Facebook pages.",
        features: [
            "Complete ORVA account & workspace registration",
            "Excel/CSV/Tally or photo + price catalog setup",
            "AI photo-to-product matching & cleanup",
            "Instagram & Facebook Business page connection",
            "First week of ready-to-publish content prepared",
        ],
        cta: "WhatsApp Admin to Register",
        href: buildAdminWhatsAppPurchaseUrl("One-Time Registration & Setup", "₹1,999 one-time"),
    },
    {
        slug: "orva-growth",
        name: "ORVA Growth",
        price: "₹3,999",
        period: "/3 months",
        badge: "Most Popular",
        description: "Everything boutiques, salons, cloud kitchens & brands need for daily Instagram & Facebook growth (just ₹1,333/mo).",
        features: [
            "AI Inventory & Universal Product Catalog",
            "Reel Studio, Carousel Studio & Story Studio",
            "24/7 Automated Instagram & Facebook Posting",
            "Upload any video or reel format for campaigns",
            "Built-in organic reach optimization on every post",
            "AI Teammates: Magic Ads, Brain, DM & Review Replies",
            "iPhone & Android Mobile App included",
        ],
        cta: "WhatsApp Admin to Buy",
        href: buildAdminWhatsAppPurchaseUrl("ORVA Growth", "₹3,999 for 3 months"),
    },
    {
        slug: "business-pro",
        name: "ORVA Business Pro",
        price: "₹5,999",
        period: "/3 months",
        badge: "All-in-One OS",
        featured: true,
        description:
            "For showrooms, hardware shops, Umrah/travel agencies & service centers — full GST + Margin billing, CRM & all ORVA Growth tools (just ₹2,000/mo).",
        features: [
            "Includes EVERYTHING in ORVA Growth (₹3,999 value)",
            "Per-product Cost, Profit Margin % & Split GST Billing",
            "Estimates, Quotations, Proforma & Tax Invoices",
            "Live Private Net Profit & Overdue Bills Dashboard",
            "Tally / Excel import + AI Vision bulk photo auto-map",
            "1-Click Publish items straight to IG & FB + Reels",
            "Customer Order/Service Tracker & 1-Tap WhatsApp Alerts",
        ],
        cta: "WhatsApp Admin to Buy",
        href: buildAdminWhatsAppPurchaseUrl("ORVA Business Pro", "₹5,999 for 3 months"),
    },
];

const faqs = [
    {
        q: "Do I need a spreadsheet or technical knowledge to start?",
        a: "Not at all! You can simply snap photos on your phone and upload them — ORVA builds your catalog, writes captions, and creates Reels automatically. If you already have an Excel/CSV/Tally sheet, you can upload that too and our AI automatically matches your product photos to each row.",
    },
    {
        q: "Does ORVA work on both iPhone and Android?",
        a: "Yes! Android users can install directly from orva.digital/download (and our official Google Play package digital.orva.app is ready), and iPhone/iPad users can install ORVA straight from Safari onto their Home Screen in 3 taps with full camera, gallery, and full-screen support.",
    },
    {
        q: "Do I stay in control before posts, ads, or WhatsApp messages go out?",
        a: "100% yes. ORVA's AI teammates draft your posts, ad angles, replies, and WhatsApp reminders — you always review, edit if you like, and tap Approve before anything publishes or sends.",
    },
    {
        q: "What kinds of businesses use ORVA & Business Pro?",
        a: "Hardware showrooms, boutiques, travel & Umrah agencies, jewelry & cosmetics stores, cloud kitchens, repair centers, salons, and local product sellers. Business Pro adapts seamlessly to both physical products and service packages.",
    },
    {
        q: "How does the 3-day free trial work?",
        a: "Register on orva.digital to unlock a strict 3-day free trial with full studio access. After 3 days, you can activate a plan directly with our team on WhatsApp (+91 92813 07982).",
    },
];

function ScrollWordReveal({ text }) {
    const containerRef = useRef(null);
    const [progress, setProgress] = useState(0.25);

    useEffect(() => {
        const el = containerRef.current;
        if (!el) return undefined;

        const update = () => {
            const rect = el.getBoundingClientRect();
            const vh = window.innerHeight || 800;
            const raw = (vh * 0.84 - rect.top) / (vh * 0.56 + rect.height * 0.4);
            setProgress(Math.max(0.12, Math.min(1, raw)));
        };

        update();
        window.addEventListener("scroll", update, { passive: true });
        return () => window.removeEventListener("scroll", update);
    }, []);

    const words = text.split(" ");

    return (
        <p
            ref={containerRef}
            className="mx-auto max-w-4xl text-center font-display text-2xl font-bold leading-[1.32] tracking-tight sm:text-4xl md:text-[42px]"
        >
            {words.map((word, idx) => {
                const threshold = idx / Math.max(1, words.length - 1);
                const lit = progress >= threshold * 0.92;
                return (
                    <span
                        key={`${word}-${idx}`}
                        className="inline-block transition-colors duration-300"
                        style={{
                            color: lit ? "#0f172a" : "rgba(15, 23, 42, 0.22)",
                            marginRight: "0.28em",
                        }}
                    >
                        {word}
                    </span>
                );
            })}
        </p>
    );
}

export function OrvaLiquidHome() {
    const router = useRouter();
    const [wordIndex, setWordIndex] = useState(0);
    const [email, setEmail] = useState("");
    const [mockupTab, setMockupTab] = useState("brain");
    const [activePromptIdx, setActivePromptIdx] = useState(0);
    const [expandedAgentId, setExpandedAgentId] = useState("ads");
    const [activeImpactId, setActiveImpactId] = useState("time");
    const [activeMainVideo, setActiveMainVideo] = useState("demo");
    const [activeReelVideo, setActiveReelVideo] = useState("all");
    const [openFaq, setOpenFaq] = useState(0);
    const [showStickyPill, setShowStickyPill] = useState(false);

    useEffect(() => {
        const interval = window.setInterval(() => {
            setWordIndex((prev) => (prev + 1) % rotatingOutcomes.length);
        }, 2800);
        return () => window.clearInterval(interval);
    }, []);

    useEffect(() => {
        const onScroll = () => {
            setShowStickyPill(window.scrollY > 560);
        };
        onScroll();
        window.addEventListener("scroll", onScroll, { passive: true });
        return () => window.removeEventListener("scroll", onScroll);
    }, []);

    const handleQuickStart = (event) => {
        event.preventDefault();
        const trimmed = email.trim();
        if (trimmed) {
            router.push(`/auth?email=${encodeURIComponent(trimmed)}`);
        } else {
            router.push("/auth");
        }
    };

    const currentPrompt = brainPrompts[activePromptIdx] || brainPrompts[0];
    const currentImpact = impactTabs.find((t) => t.id === activeImpactId) || impactTabs[0];

    const leftBrainNodes = [
        { label: "Phone Camera", icon: Camera, y: 42 },
        { label: "Tally / Excel", icon: FileSpreadsheet, y: 112 },
        { label: "Instagram", icon: Film, y: 182 },
        { label: "Facebook", icon: Send, y: 252 },
    ];

    const rightBrainNodes = [
        { label: "Meta Ads", icon: Megaphone, y: 42 },
        { label: "WhatsApp", icon: MessageSquareHeart, y: 112 },
        { label: "Google Reviews", icon: Star, y: 182 },
        { label: "GST Billing", icon: Briefcase, y: 252 },
    ];

    return (
        <main className="orva-light-scope relative overflow-x-clip bg-[#F7F9FC] text-slate-900">
            {/* Ambient Liquid Orbs */}
            <div
                aria-hidden="true"
                className="orva-orb-a pointer-events-none absolute -left-32 top-16 h-[420px] w-[420px] rounded-full bg-[radial-gradient(circle,rgba(56,189,248,0.18),rgba(37,99,235,0.06)_55%,transparent_72%)] blur-3xl"
            />
            <div
                aria-hidden="true"
                className="orva-orb-b pointer-events-none absolute -right-28 top-28 h-[460px] w-[460px] rounded-full bg-[radial-gradient(circle,rgba(99,102,241,0.14),rgba(14,165,233,0.07)_55%,transparent_72%)] blur-3xl"
            />

            {/* ==============================================================
                1. LIQUID BLUR-SHIMMER HERO + INTERACTIVE LIVE WORKSPACE
            ============================================================== */}
            <section className="relative overflow-hidden px-4 pb-16 pt-12 sm:px-6 sm:pt-16 md:pb-24 md:pt-20">
                <OrvaCosmicGlacierBackdrop variant="light" className="opacity-65" />
                <div className="relative z-10 mx-auto max-w-5xl text-center">
                    <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-white px-4 py-1.5 text-xs font-bold tracking-wide text-blue-700 shadow-xs">
                        <span className="relative flex h-2 w-2">
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-500 opacity-75" />
                            <span className="relative inline-flex h-2 w-2 rounded-full bg-blue-600" />
                        </span>
                        AI Marketing Teammates + Business Pro OS
                    </div>

                    <h1 className="mx-auto mt-6 max-w-4xl font-display text-[36px] font-bold leading-[1.15] tracking-[-0.03em] text-slate-950 sm:text-6xl md:text-[68px]">
                        <span>AI teammates that bring you</span>{" "}
                        <span className="mt-1 block sm:mt-0 sm:inline-block sm:min-w-[320px]">
                            <span key={rotatingOutcomes[wordIndex]} className="orva-liquid-word">
                                {rotatingOutcomes[wordIndex]}
                            </span>
                        </span>
                    </h1>

                    <p className="mx-auto mt-5 max-w-2xl text-base font-medium leading-7 text-slate-700 sm:text-lg">
                        for every channel your business runs on.{" "}
                        <span className="font-bold text-slate-950">
                            Instagram. Facebook. Ads. WhatsApp. GST Billing.
                        </span>
                    </p>

                    {/* Floating Liquid Glass Email + Start Pill */}
                    <form
                        onSubmit={handleQuickStart}
                        className="orva-liquid-surface mx-auto mt-8 flex max-w-lg flex-col gap-2 rounded-[28px] p-2 sm:flex-row sm:items-center sm:rounded-full"
                    >
                        <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="Enter your business email"
                            aria-label="Enter your business email"
                            className="min-h-12 flex-1 rounded-full bg-transparent px-5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
                        />
                        <button
                            type="submit"
                            className="orva-liquid-pill-btn inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-full px-6 text-sm font-bold"
                        >
                            Start 3-Day Free Trial
                            <ArrowRight className="h-4 w-4" />
                        </button>
                    </form>

                    <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs font-semibold text-slate-500">
                        <Link
                            href="/download"
                            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white/80 px-3.5 py-1.5 text-slate-700 shadow-2xs transition hover:border-blue-300 hover:text-blue-700"
                        >
                            <Smartphone className="h-3.5 w-3.5 text-blue-600" />
                            Install on iPhone &amp; Android
                        </Link>
                        <a
                            href="#videos"
                            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white/80 px-3.5 py-1.5 text-slate-700 shadow-2xs transition hover:border-blue-300 hover:text-blue-700"
                        >
                            <Play className="h-3.5 w-3.5 fill-blue-600 text-blue-600" />
                            Watch ORVA in Action
                        </a>
                        <span className="hidden sm:inline">•</span>
                        <span>Strict 3-day free trial · No credit card needed</span>
                    </div>
                </div>

                {/* ==========================================================
                    INTERACTIVE app.orva.digital GLASS BROWSER MOCKUP
                ========================================================== */}
                <div className="relative z-10 mx-auto mt-12 max-w-5xl">
                    <div className="orva-liquid-surface overflow-hidden rounded-[28px] border border-white/90 shadow-[0_32px_90px_-24px_rgba(15,25,35,0.2)]">
                        {/* Browser top bar */}
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 bg-white/75 px-4 py-3 sm:px-6">
                            <div className="flex items-center gap-2">
                                <span className="h-3 w-3 rounded-full bg-rose-400" />
                                <span className="h-3 w-3 rounded-full bg-amber-400" />
                                <span className="h-3 w-3 rounded-full bg-emerald-400" />
                            </div>
                            <div className="rounded-full border border-slate-200/90 bg-slate-100/80 px-4 py-1 text-xs font-semibold text-slate-500">
                                app.orva.digital
                            </div>
                            <div className="flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700">
                                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                                6 AI Teammates Online
                            </div>
                        </div>

                        <div className="grid md:grid-cols-[210px_1fr]">
                            {/* Left Interactive Sidebar */}
                            <div className="flex gap-2 overflow-x-auto border-b border-slate-200/80 bg-slate-50/75 p-3 md:flex-col md:border-b-0 md:border-r md:p-4">
                                {[
                                    { id: "brain", label: "ORVA Brain", icon: BrainCircuit, pill: "Live" },
                                    { id: "agents", label: "AI Teammates", icon: Sparkles, pill: "5" },
                                    { id: "video", label: "Watch Demo", icon: Play, pill: "2m" },
                                ].map((tab) => {
                                    const Icon = tab.icon;
                                    const active = mockupTab === tab.id;
                                    return (
                                        <button
                                            key={tab.id}
                                            type="button"
                                            onClick={() => setMockupTab(tab.id)}
                                            className={`flex shrink-0 cursor-pointer items-center justify-between gap-2.5 rounded-2xl px-3.5 py-2.5 text-left text-xs font-bold transition-all sm:text-sm ${
                                                active
                                                    ? "bg-blue-600 text-white shadow-md shadow-blue-600/25"
                                                    : "text-slate-600 hover:bg-white hover:text-slate-950"
                                            }`}
                                        >
                                            <span className="flex items-center gap-2">
                                                <Icon className="h-4 w-4" />
                                                {tab.label}
                                            </span>
                                            <span
                                                className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                                                    active
                                                        ? "bg-white/20 text-white"
                                                        : "bg-slate-200/80 text-slate-600"
                                                }`}
                                            >
                                                {tab.pill}
                                            </span>
                                        </button>
                                    );
                                })}

                                <div className="mt-auto hidden rounded-2xl border border-blue-100 bg-blue-50/70 p-3 md:block">
                                    <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
                                        Human-in-the-loop
                                    </p>
                                    <p className="mt-1 text-xs leading-5 text-slate-600">
                                        AI proposes ads, posts &amp; WhatsApp reminders. You tap once to approve.
                                    </p>
                                </div>
                            </div>

                            {/* Right Interactive Stage */}
                            <div className="bg-white/90 p-5 sm:p-7">
                                {mockupTab === "brain" ? (
                                    <div>
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div>
                                                <h2 className="text-lg font-extrabold text-slate-950">
                                                    ORVA Marketing Brain
                                                </h2>
                                                <p className="text-xs text-slate-500">
                                                    Live data flowing between your catalog, socials, ads &amp; billing
                                                </p>
                                            </div>
                                            <Link
                                                href="/dashboard/ai-teammates"
                                                className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 transition hover:bg-blue-100"
                                            >
                                                Open Live Brain
                                                <ArrowRight className="h-3.5 w-3.5" />
                                            </Link>
                                        </div>

                                        {/* Animated SVG Data-Flow Network */}
                                        <div className="relative mt-5 overflow-hidden rounded-3xl border border-slate-200/80 bg-[radial-gradient(circle_at_50%_45%,rgba(219,234,254,0.65),rgba(248,250,252,0.95)_68%)] p-4 sm:p-6">
                                            <div className="relative mx-auto grid max-w-3xl grid-cols-1 items-center gap-4 sm:grid-cols-[1fr_170px_1fr]">
                                                {/* Animated SVG Beams (Desktop/Tablet) */}
                                                <svg
                                                    viewBox="0 0 640 294"
                                                    className="pointer-events-none absolute inset-0 hidden h-full w-full sm:block"
                                                    preserveAspectRatio="none"
                                                    aria-hidden="true"
                                                >
                                                    <defs>
                                                        <linearGradient id="orvaBeamL" x1="0%" y1="0%" x2="100%" y2="0%">
                                                            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.35" />
                                                            <stop offset="100%" stopColor="#1b4fd8" stopOpacity="0.95" />
                                                        </linearGradient>
                                                        <linearGradient id="orvaBeamR" x1="100%" y1="0%" x2="0%" y2="0%">
                                                            <stop offset="0%" stopColor="#10b981" stopOpacity="0.45" />
                                                            <stop offset="100%" stopColor="#2563eb" stopOpacity="0.95" />
                                                        </linearGradient>
                                                    </defs>
                                                    {[38, 110, 182, 254].map((y, i) => (
                                                        <g key={`beam-${y}`}>
                                                            <path
                                                                d={`M 168 ${y} C 235 ${y}, 245 147, 290 147`}
                                                                fill="none"
                                                                stroke="url(#orvaBeamL)"
                                                                strokeWidth="2.2"
                                                                className={i % 2 === 0 ? "orva-beam-path" : "orva-beam-path-fast"}
                                                            />
                                                            <path
                                                                d={`M 472 ${y} C 405 ${y}, 395 147, 350 147`}
                                                                fill="none"
                                                                stroke="url(#orvaBeamR)"
                                                                strokeWidth="2.2"
                                                                className={i % 2 === 1 ? "orva-beam-path" : "orva-beam-path-fast"}
                                                            />
                                                        </g>
                                                    ))}
                                                </svg>

                                                {/* Left Channel Nodes */}
                                                <div className="relative z-10 grid grid-cols-2 gap-2.5 sm:grid-cols-1">
                                                    {leftBrainNodes.map((node) => {
                                                        const Icon = node.icon;
                                                        return (
                                                            <div
                                                                key={node.label}
                                                                className="flex items-center gap-2.5 rounded-2xl border border-white bg-white/90 px-3.5 py-2.5 shadow-sm backdrop-blur-md"
                                                            >
                                                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                                                                    <Icon className="h-4 w-4" />
                                                                </span>
                                                                <span className="text-xs font-bold text-slate-800">
                                                                    {node.label}
                                                                </span>
                                                            </div>
                                                        );
                                                    })}
                                                </div>

                                                {/* Pulsing Central ORVA Brain Core */}
                                                <div className="relative z-10 mx-auto my-2 flex flex-col items-center justify-center">
                                                    <div className="relative flex h-28 w-28 items-center justify-center">
                                                        <span className="orva-pulse-halo absolute inset-0 rounded-full bg-blue-500/20" />
                                                        <span
                                                            className="orva-pulse-halo absolute inset-2 rounded-full bg-sky-400/25"
                                                            style={{ animationDelay: "0.9s" }}
                                                        />
                                                        <div className="orva-soft-bob relative flex h-20 w-20 flex-col items-center justify-center rounded-3xl bg-gradient-to-br from-[#1b4fd8] via-[#2563eb] to-[#0ea5e9] text-white shadow-[0_18px_40px_rgba(27,79,216,0.45)] ring-4 ring-white">
                                                            <BrainCircuit className="h-8 w-8" />
                                                            <span className="mt-0.5 text-[10px] font-black tracking-wider">
                                                                ORVA AI
                                                            </span>
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* Right Channel Nodes */}
                                                <div className="relative z-10 grid grid-cols-2 gap-2.5 sm:grid-cols-1">
                                                    {rightBrainNodes.map((node) => {
                                                        const Icon = node.icon;
                                                        return (
                                                            <div
                                                                key={node.label}
                                                                className="flex items-center gap-2.5 rounded-2xl border border-white bg-white/90 px-3.5 py-2.5 shadow-sm backdrop-blur-md"
                                                            >
                                                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                                                                    <Icon className="h-4 w-4" />
                                                                </span>
                                                                <span className="text-xs font-bold text-slate-800">
                                                                    {node.label}
                                                                </span>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </div>

                                            {/* Interactive Prompt Bar inside Brain */}
                                            <div className="mt-5 rounded-2xl border border-blue-200/80 bg-white/95 p-4 shadow-sm">
                                                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                                                    Tap a prompt to see ORVA Brain respond live:
                                                </p>
                                                <div className="mt-2.5 flex flex-wrap gap-2">
                                                    {brainPrompts.map((p, idx) => (
                                                        <button
                                                            key={p.id}
                                                            type="button"
                                                            onClick={() => setActivePromptIdx(idx)}
                                                            className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                                                                activePromptIdx === idx
                                                                    ? "bg-slate-900 text-white shadow-xs"
                                                                    : "bg-slate-100 text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                                                            }`}
                                                        >
                                                            “{p.label}”
                                                        </button>
                                                    ))}
                                                </div>
                                                <div
                                                    key={currentPrompt.id}
                                                    className="mt-3.5 animate-[dock-rise_280ms_cubic-bezier(0.22,1,0.36,1)_both] rounded-2xl border border-blue-100 bg-blue-50/70 p-3.5"
                                                >
                                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                                        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-blue-700">
                                                            <Sparkles className="h-3.5 w-3.5" />
                                                            {currentPrompt.tag}
                                                        </span>
                                                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
                                                            {currentPrompt.metric}
                                                        </span>
                                                    </div>
                                                    <p className="mt-1.5 text-sm leading-6 text-slate-700">
                                                        {currentPrompt.response}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ) : mockupTab === "agents" ? (
                                    <div>
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div>
                                                <h2 className="text-lg font-extrabold text-slate-950">
                                                    Your Active AI Teammates
                                                </h2>
                                                <p className="text-xs text-slate-500">
                                                    Working together inside your ORVA dashboard 24/7
                                                </p>
                                            </div>
                                            <Link
                                                href="/dashboard/ai-teammates"
                                                className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-blue-700"
                                            >
                                                Launch Hub
                                                <ArrowRight className="h-3.5 w-3.5" />
                                            </Link>
                                        </div>

                                        <div className="mt-4 grid gap-2.5">
                                            {liveAgentsTable.map((agent) => (
                                                <div
                                                    key={agent.name}
                                                    className="orva-specular-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/85 bg-white p-3.5 shadow-2xs"
                                                >
                                                    <div className="flex items-center gap-3">
                                                        <div
                                                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${agent.color} text-white shadow-sm`}
                                                        >
                                                            <Zap className="h-4 w-4" />
                                                        </div>
                                                        <div>
                                                            <p className="text-sm font-bold text-slate-950">
                                                                {agent.name}
                                                            </p>
                                                            <p className="text-xs text-slate-500">
                                                                {agent.role}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-2.5">
                                                        <span className="hidden text-xs font-medium text-slate-400 sm:inline">
                                                            {agent.schedule}
                                                        </span>
                                                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                                                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                                            {agent.badge}
                                                        </span>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ) : (
                                    <div>
                                        <div className="flex items-center justify-between gap-2">
                                            <div>
                                                <h2 className="text-lg font-extrabold text-slate-950">
                                                    ORVA Live Product Walkthrough
                                                </h2>
                                                <p className="text-xs text-slate-500">
                                                    See Tally/Excel import, AI photo mapping, GST billing &amp; social publishing
                                                </p>
                                            </div>
                                        </div>
                                        <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 shadow-lg">
                                            <video
                                                src="/videos/orva-business-pro-demo.mp4"
                                                poster="/videos/orva-business-pro-demo-poster.jpg"
                                                controls
                                                playsInline
                                                preload="metadata"
                                                className="aspect-video w-full object-cover"
                                            />
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* ==============================================================
                2. SCROLL-SCRUBBED WORD-BY-WORD EDITORIAL STATEMENT
            ============================================================== */}
            <section className="border-y border-slate-200/80 bg-white px-5 py-20 sm:px-8 sm:py-28">
                <ScrollWordReveal text="We plug AI teammates directly into your shop, showroom, or service business — turning everyday phone photos, Tally sheets, and customer chats into daily reach, targeted ads, and paid invoices." />
            </section>

            {/* ==============================================================
                3. LIQUID EXPANDING HORIZONTAL ACCORDION (AI TEAMMATES)
            ============================================================== */}
            <section id="ai-teammates" className="px-4 py-20 sm:px-6 md:py-24">
                <div className="mx-auto max-w-6xl">
                    <div className="max-w-2xl">
                        <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-blue-600">
                            Meet Your ORVA AI Team
                        </p>
                        <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-950 sm:text-5xl">
                            Every teammate masters one growth job.
                        </h2>
                        <p className="mt-3 text-base text-slate-600">
                            Hover or tap any teammate card to explore what it automates for your business.
                        </p>
                    </div>

                    {/* Desktop Horizontal Liquid Accordion + Mobile Clean Stack */}
                    <div className="mt-10 flex flex-col gap-3.5 lg:h-[430px] lg:flex-row">
                        {teammateAccordion.map((agent) => {
                            const Icon = agent.icon;
                            const isExpanded = expandedAgentId === agent.id;
                            return (
                                <div
                                    key={agent.id}
                                    onMouseEnter={() => setExpandedAgentId(agent.id)}
                                    onClick={() => setExpandedAgentId(agent.id)}
                                    className={`orva-accordion-card orva-specular-card relative cursor-pointer overflow-hidden rounded-[28px] border p-6 shadow-sm ${
                                        isExpanded
                                            ? "border-blue-300 bg-white shadow-[0_24px_60px_-20px_rgba(27,79,216,0.22)] lg:flex-[3.4]"
                                            : "border-slate-200/90 bg-white/80 hover:border-blue-200 lg:flex-[0.85]"
                                    }`}
                                >
                                    <div className="relative z-10 flex h-full flex-col justify-between">
                                        <div>
                                            <div className="flex items-center justify-between gap-3">
                                                <div
                                                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${agent.gradient} text-white shadow-md`}
                                                >
                                                    <Icon className="h-6 w-6" />
                                                </div>
                                                {isExpanded ? (
                                                    <span
                                                        className={`rounded-full px-3 py-1 text-xs font-bold ${agent.softBg} ${agent.accentText}`}
                                                    >
                                                        {agent.eyebrow}
                                                    </span>
                                                ) : null}
                                            </div>

                                            {isExpanded ? (
                                                <div className="mt-5 animate-[dock-rise_260ms_cubic-bezier(0.22,1,0.36,1)_both]">
                                                    <h3 className="font-display text-2xl font-bold text-slate-950">
                                                        {agent.title}
                                                    </h3>
                                                    <p className="mt-1.5 text-sm font-semibold text-blue-700">
                                                        {agent.headline}
                                                    </p>
                                                    <p className="mt-3 text-sm leading-6 text-slate-600">
                                                        {agent.detail}
                                                    </p>
                                                    <ul className="mt-4 space-y-2">
                                                        {agent.bullets.map((b) => (
                                                            <li
                                                                key={b}
                                                                className="flex items-center gap-2 text-xs font-semibold text-slate-700"
                                                            >
                                                                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                                                                {b}
                                                            </li>
                                                        ))}
                                                    </ul>
                                                </div>
                                            ) : (
                                                <div className="mt-4 lg:mt-8">
                                                    <h3 className="font-display text-lg font-bold text-slate-900">
                                                        {agent.short}
                                                    </h3>
                                                    <p className="mt-1 text-xs font-medium text-slate-500">
                                                        {agent.eyebrow}
                                                    </p>
                                                </div>
                                            )}
                                        </div>

                                        {isExpanded ? (
                                            <div className="mt-6">
                                                <Link
                                                    href={agent.href}
                                                    onClick={(e) => e.stopPropagation()}
                                                    className="orva-liquid-pill-btn inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold"
                                                >
                                                    {agent.cta}
                                                    <ArrowRight className="h-3.5 w-3.5" />
                                                </Link>
                                            </div>
                                        ) : (
                                            <div className="mt-4 hidden items-center text-xs font-bold text-blue-600 lg:flex">
                                                Hover to expand →
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </section>

            {/* ==============================================================
                4. REAL ORVA MARKETING VIDEOS THEATER
            ============================================================== */}
            <section
                id="videos"
                className="relative overflow-hidden bg-[#0b1424] px-4 py-20 text-white sm:px-6 md:py-24"
            >
                <OrvaCosmicGlacierBackdrop variant="dark" />
                <div
                    aria-hidden="true"
                    className="orva-orb-a pointer-events-none absolute -left-24 top-10 h-96 w-96 rounded-full bg-blue-600/20 blur-3xl"
                />
                <div
                    aria-hidden="true"
                    className="orva-orb-b pointer-events-none absolute -right-24 bottom-0 h-96 w-96 rounded-full bg-cyan-400/15 blur-3xl"
                />

                <div className="relative mx-auto max-w-6xl">
                    <div className="flex flex-wrap items-end justify-between gap-4">
                        <div className="max-w-2xl">
                            <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-sky-400">
                                Watch ORVA In Action
                            </p>
                            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-5xl">
                                Real product walkthroughs &amp; mobile reels.
                            </h2>
                            <p className="mt-3 text-sm leading-6 text-slate-300 sm:text-base">
                                Watch how business owners upload Excel/Tally sheets, auto-map photos, generate GST bills, and publish Reels to Instagram &amp; Facebook in minutes.
                            </p>
                        </div>
                        <Link
                            href="/auth"
                            className="orva-liquid-pill-btn inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-bold"
                        >
                            Try It Free (3 Days)
                            <ArrowRight className="h-4 w-4" />
                        </Link>
                    </div>

                    <div className="mt-10 grid items-start gap-8 lg:grid-cols-[1.45fr_0.85fr]">
                        {/* Left Widescreen Theater */}
                        <div className="rounded-[28px] border border-white/15 bg-white/[0.05] p-4 shadow-2xl backdrop-blur-xl sm:p-5">
                            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setActiveMainVideo("demo")}
                                        className={`cursor-pointer rounded-full px-4 py-1.5 text-xs font-bold transition ${
                                            activeMainVideo === "demo"
                                                ? "bg-blue-500 text-white shadow-md shadow-blue-500/30"
                                                : "bg-white/10 text-slate-300 hover:bg-white/15"
                                        }`}
                                    >
                                        Business Pro Live Demo (2:21)
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setActiveMainVideo("explainer")}
                                        className={`cursor-pointer rounded-full px-4 py-1.5 text-xs font-bold transition ${
                                            activeMainVideo === "explainer"
                                                ? "bg-blue-500 text-white shadow-md shadow-blue-500/30"
                                                : "bg-white/10 text-slate-300 hover:bg-white/15"
                                        }`}
                                    >
                                        ORVA Platform Explainer
                                    </button>
                                </div>
                                <span className="text-xs font-semibold text-sky-300">HD Audio &amp; Video</span>
                            </div>

                            <div className="overflow-hidden rounded-2xl border border-white/10 bg-black">
                                <video
                                    key={activeMainVideo}
                                    src={
                                        activeMainVideo === "demo"
                                            ? "/videos/orva-business-pro-demo.mp4"
                                            : "/ikigai-explainer.mp4"
                                    }
                                    poster={
                                        activeMainVideo === "demo"
                                            ? "/videos/orva-business-pro-demo-poster.jpg"
                                            : "/ikigai-explainer-poster.svg"
                                    }
                                    controls
                                    playsInline
                                    preload="metadata"
                                    className="aspect-video w-full object-cover"
                                />
                            </div>
                            <p className="mt-3 text-xs leading-5 text-slate-300">
                                {activeMainVideo === "demo"
                                    ? "Full walkthrough of ORVA Business Pro: Tally/Excel upload, AI photo auto-mapping, per-item margin + split GST invoicing, and WhatsApp follow-ups."
                                    : "Quick overview of how ORVA turns phone product photos into an AI catalog and scheduled Instagram & Facebook content."}
                            </p>
                        </div>

                        {/* Right 9:16 Vertical Reel Phone Showcase */}
                        <div className="rounded-[28px] border border-white/15 bg-white/[0.05] p-4 shadow-2xl backdrop-blur-xl sm:p-5">
                            <div className="mb-4 flex items-center justify-between gap-2">
                                <div className="flex gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setActiveReelVideo("all")}
                                        className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                                            activeReelVideo === "all"
                                                ? "bg-emerald-500 text-white"
                                                : "bg-white/10 text-slate-300 hover:bg-white/15"
                                        }`}
                                    >
                                        All Features Reel
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setActiveReelVideo("pro")}
                                        className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                                            activeReelVideo === "pro"
                                                ? "bg-emerald-500 text-white"
                                                : "bg-white/10 text-slate-300 hover:bg-white/15"
                                        }`}
                                    >
                                        Business Pro Reel
                                    </button>
                                </div>
                            </div>

                            <div className="mx-auto max-w-[270px] overflow-hidden rounded-[30px] border-[6px] border-slate-800 bg-black shadow-2xl">
                                <video
                                    key={activeReelVideo}
                                    src={
                                        activeReelVideo === "all"
                                            ? "/videos/orva-all-features-reel.mp4"
                                            : "/videos/orva-business-pro-reel.mp4"
                                    }
                                    poster={
                                        activeReelVideo === "all"
                                            ? "/videos/orva-all-features-reel-poster.jpg"
                                            : "/videos/orva-business-pro-reel-poster.jpg"
                                    }
                                    controls
                                    playsInline
                                    preload="metadata"
                                    className="aspect-[9/16] w-full object-cover"
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* ==============================================================
                5. BEFORE VS AFTER IMPACT TABS + INTERACTIVE IPHONE MOCKUP
            ============================================================== */}
            <section className="px-4 py-20 sm:px-6 md:py-24">
                <div className="mx-auto max-w-6xl">
                    <div className="text-center">
                        <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-blue-600">
                            Built For Real Business Speed
                        </p>
                        <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-950 sm:text-5xl">
                            Your daily workflow will never feel the same.
                        </h2>

                        {/* Liquid Segmented Tabs */}
                        <div className="mt-7 inline-flex flex-wrap justify-center gap-1.5 rounded-full border border-slate-200 bg-white p-1.5 shadow-sm">
                            {impactTabs.map((tab) => (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setActiveImpactId(tab.id)}
                                    className={`cursor-pointer rounded-full px-5 py-2.5 text-xs font-bold transition-all sm:text-sm ${
                                        activeImpactId === tab.id
                                            ? "bg-slate-950 text-white shadow-md"
                                            : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
                                    }`}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div
                        key={currentImpact.id}
                        className="mt-10 grid items-center gap-6 animate-[dock-rise_320ms_cubic-bezier(0.22,1,0.36,1)_both] lg:grid-cols-[1.25fr_0.85fr]"
                    >
                        {/* Left Before / After Cards */}
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="rounded-3xl border border-slate-200/90 bg-white/80 p-6">
                                <span className="inline-flex rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700">
                                    Before ORVA
                                </span>
                                <h3 className="mt-3 text-lg font-bold text-slate-900">
                                    {currentImpact.beforeTitle}
                                </h3>
                                <ul className="mt-4 space-y-3 text-sm leading-6 text-slate-600">
                                    {currentImpact.beforeItems.map((item) => (
                                        <li key={item} className="flex items-start gap-2.5">
                                            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-400" />
                                            <span>{item}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>

                            <div className="orva-specular-card rounded-3xl border border-blue-200 bg-gradient-to-b from-blue-50/80 to-white p-6 shadow-md">
                                <span className="inline-flex rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                                    With ORVA
                                </span>
                                <h3 className="mt-3 text-lg font-bold text-slate-950">
                                    {currentImpact.afterTitle}
                                </h3>
                                <ul className="mt-4 space-y-3 text-sm leading-6 text-slate-700">
                                    {currentImpact.afterItems.map((item) => (
                                        <li key={item} className="flex items-start gap-2.5">
                                            <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-blue-600" />
                                            <span>{item}</span>
                                        </li>
                                    ))}
                                </ul>
                                <div className="mt-5 rounded-2xl bg-slate-950 px-4 py-3 text-white">
                                    <p className="text-2xl font-black tracking-tight text-sky-300">
                                        {currentImpact.statValue}
                                    </p>
                                    <p className="text-xs font-medium text-slate-300">
                                        {currentImpact.statLabel}
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Right Interactive iPhone Approval Mockup */}
                        <div className="mx-auto w-full max-w-[320px] rounded-[42px] border-[8px] border-slate-950 bg-gradient-to-b from-[#0d192e] via-[#13264a] to-[#0c1626] p-5 text-white shadow-[0_30px_70px_-18px_rgba(15,25,35,0.45)]">
                            <div className="mx-auto mb-5 h-5 w-24 rounded-full bg-black/80" />
                            <div className="text-center">
                                <p className="text-xs font-semibold uppercase tracking-widest text-sky-300/80">
                                    ORVA Mobile App
                                </p>
                                <p className="mt-1 font-display text-3xl font-bold">9:41</p>
                                <p className="text-xs text-white/60">Approve on the go · iPhone &amp; Android</p>
                            </div>

                            <div className="mt-6 rounded-3xl border border-white/20 bg-white/12 p-4 backdrop-blur-xl">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-200">
                                        <BellRing className="h-3.5 w-3.5" />
                                        {currentImpact.phoneBadge}
                                    </span>
                                    <span className="text-[10px] font-semibold text-white/60">now</span>
                                </div>
                                <p className="mt-2.5 text-xs leading-5 text-white/90">
                                    {currentImpact.phoneMsg}
                                </p>
                                <div className="mt-3.5 flex gap-2">
                                    <Link
                                        href="/dashboard"
                                        className="flex-1 rounded-xl bg-blue-500 py-2 text-center text-[11px] font-bold text-white transition hover:bg-blue-400"
                                    >
                                        {currentImpact.phoneAction}
                                    </Link>
                                    <span className="rounded-xl bg-white/10 px-3 py-2 text-[11px] font-semibold text-white/75">
                                        Edit
                                    </span>
                                </div>
                            </div>

                            <div className="mt-4 flex items-center justify-center gap-2 text-[11px] text-white/60">
                                <CalendarClock className="h-3.5 w-3.5 text-emerald-400" />
                                Zero posts go live without your approval
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* ==============================================================
                6. PRICING (PRESERVES 3-DAY TRIAL + BUSINESS PRO ₹30,000)
            ============================================================== */}
            <section id="pricing" className="border-t border-slate-200/80 bg-white px-4 py-20 sm:px-6 md:py-24">
                <div className="mx-auto max-w-6xl">
                    <div className="max-w-3xl">
                        <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-blue-600">
                            Pricing
                        </p>
                        <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-950 sm:text-5xl">
                            Simple, transparent plans for every stage.
                        </h2>
                        <p className="mt-3 text-base text-slate-700">
                            Start with a strict <strong>3-day free trial (₹0)</strong>. Ready to activate? Tap any plan below to contact <strong>ORVA Admin on WhatsApp (+91 92813 07982)</strong> for instant activation.
                        </p>
                    </div>

                    <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                        {homePricingPlans.map((plan) => (
                            <article
                                key={plan.name}
                                className={`orva-specular-card flex h-full flex-col rounded-[28px] border p-7 ${
                                    plan.featured
                                        ? "border-blue-600 bg-slate-950 text-white shadow-[0_26px_64px_rgba(27,79,216,0.28)] sm:col-span-2 lg:col-span-1"
                                        : "border-slate-200 bg-white text-slate-900 shadow-sm"
                                }`}
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <span
                                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
                                            plan.featured
                                                ? "bg-blue-500/20 text-sky-300"
                                                : "bg-blue-50 text-blue-700"
                                        }`}
                                    >
                                        {plan.featured ? <Briefcase className="h-3.5 w-3.5" /> : null}
                                        {plan.badge}
                                    </span>
                                    <span
                                        className={`text-xs font-bold ${
                                            plan.featured ? "text-emerald-300" : "text-slate-600"
                                        }`}
                                    >
                                        {plan.period}
                                    </span>
                                </div>

                                <h3
                                    className={`mt-4 font-display text-2xl font-bold ${
                                        plan.featured ? "text-white" : "text-slate-950"
                                    }`}
                                >
                                    {plan.name}
                                </h3>
                                <p
                                    className={`mt-2 text-sm leading-6 ${
                                        plan.featured ? "text-slate-300" : "text-slate-600"
                                    }`}
                                >
                                    {plan.description}
                                </p>

                                <p
                                    className={`mt-5 text-4xl font-black tracking-tight ${
                                        plan.featured ? "text-white" : "text-slate-950"
                                    }`}
                                >
                                    {plan.price}
                                </p>

                                <ul className="mt-6 flex-1 space-y-2.5 text-sm">
                                    {plan.features.map((feat) => (
                                        <li
                                            key={feat}
                                            className={`flex items-start gap-2.5 ${
                                                plan.featured ? "text-slate-200" : "text-slate-700"
                                            }`}
                                        >
                                            <CheckCircle2
                                                className={`mt-0.5 h-4 w-4 shrink-0 ${
                                                    plan.featured ? "text-emerald-400" : "text-blue-600"
                                                }`}
                                            />
                                            <span>{feat}</span>
                                        </li>
                                    ))}
                                </ul>

                                <div className="mt-7 space-y-2.5">
                                    <a
                                        href={plan.href}
                                        target="_blank"
                                        rel="noreferrer"
                                        className={`inline-flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-sm font-extrabold transition ${
                                            plan.featured
                                                ? "bg-emerald-500 text-white hover:bg-emerald-400"
                                                : "orva-liquid-pill-btn"
                                        }`}
                                    >
                                        <MessageCircle className="h-4 w-4" />
                                        {plan.cta}
                                        <ArrowRight className="h-4 w-4" />
                                    </a>
                                    <p
                                        className={`text-center text-xs font-semibold ${
                                            plan.featured ? "text-sky-300" : "text-slate-600"
                                        }`}
                                    >
                                        WhatsApp / Call ORVA Admin: +91 92813 07982
                                    </p>
                                </div>
                            </article>
                        ))}
                    </div>

                    {/* Human-Assisted Dedicated Specialist Options */}
                    <div className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-md sm:p-8">
                        <div className="max-w-2xl">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-indigo-700">
                                <UserCheck className="h-3.5 w-3.5" />
                                Human-Assisted · Done-For-You Options
                            </span>
                            <h3 className="mt-3 font-display text-2xl font-bold text-slate-950 sm:text-3xl">
                                Too busy to manage it yourself? Let an ORVA Specialist run it for you.
                            </h3>
                            <p className="mt-2 text-sm leading-6 text-slate-600">
                                Get a dedicated ORVA human specialist to upload your photos &amp; sheets, design weekly Reels &amp; posts, keep your catalog updated, and support you directly on WhatsApp.
                            </p>
                        </div>

                        <div className="mt-6 grid gap-4 md:grid-cols-2">
                            <div className="flex flex-col justify-between rounded-2xl border border-indigo-200 bg-indigo-50/70 p-5">
                                <div>
                                    <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-extrabold text-indigo-700">
                                        Growth + Human Specialist
                                    </span>
                                    <div className="mt-3 flex items-baseline gap-2">
                                        <span className="text-3xl font-black text-slate-950">₹7,999</span>
                                        <span className="text-xs font-bold text-indigo-700">/3 months</span>
                                    </div>
                                    <p className="mt-2 text-xs leading-5 text-slate-700">
                                        Full <strong>ORVA Growth</strong> package + dedicated human specialist handling your product uploads, Reels, Carousels, weekly IG &amp; FB posting &amp; catalog updates.
                                    </p>
                                </div>
                                <a
                                    href={buildAdminWhatsAppPurchaseUrl("ORVA Growth + Human Specialist", "₹7,999 for 3 months")}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="orva-liquid-pill-btn mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full py-3 text-sm font-extrabold"
                                >
                                    <MessageCircle className="h-4 w-4" />
                                    WhatsApp Admin — ₹7,999 / 3 mo
                                </a>
                            </div>

                            <div className="flex flex-col justify-between rounded-2xl border border-slate-900 bg-slate-950 p-5 text-white">
                                <div>
                                    <span className="rounded-full bg-emerald-500/20 px-2.5 py-1 text-[11px] font-extrabold text-emerald-300">
                                        Business Pro + Human Specialist
                                    </span>
                                    <div className="mt-3 flex items-baseline gap-2">
                                        <span className="text-3xl font-black text-white">₹14,999</span>
                                        <span className="text-xs font-bold text-sky-300">/3 months (all-in)</span>
                                    </div>
                                    <p className="mt-2 text-xs leading-5 text-slate-300">
                                        Complete <strong className="text-white">ORVA Business Pro OS</strong> (GST &amp; margin billing, Tally/Excel sync, WhatsApp CRM + full IG/FB marketing) + dedicated human specialist handling everything for you.
                                    </p>
                                </div>
                                <a
                                    href={buildAdminWhatsAppPurchaseUrl("ORVA Business Pro + Human Specialist", "₹14,999 for 3 months")}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-emerald-500 py-3 text-sm font-extrabold text-white transition hover:bg-emerald-400"
                                >
                                    <MessageCircle className="h-4 w-4" />
                                    WhatsApp Admin — ₹14,999 / 3 mo
                                </a>
                            </div>
                        </div>
                    </div>

                    {/* Managed Ads Add-On Spotlight */}
                    <div className="mt-8 rounded-3xl border border-blue-200 bg-gradient-to-r from-[#0f1f40] via-[#132957] to-[#1b4fd8] p-6 text-white shadow-xl sm:p-8">
                        <div className="grid items-center gap-6 lg:grid-cols-[1.4fr_0.85fr]">
                            <div>
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-400/20 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-sky-200">
                                    <Megaphone className="h-3.5 w-3.5" />
                                    Managed Ads Add-On · Lower Cost Than Agencies
                                </span>
                                <h3 className="mt-3 font-display text-2xl font-bold text-white sm:text-3xl">
                                    Want us to run your Instagram, Facebook &amp; WhatsApp Ads?
                                </h3>
                                <p className="mt-2 text-sm leading-6 text-blue-100">
                                    Get done-for-you ad creatives, local showroom targeting, and daily campaign optimization for just <strong className="text-white">₹4,999/month</strong> — far lower than typical ad agencies — plus your own direct ad budget paid straight to Meta or Google with zero hidden markup.
                                </p>
                            </div>
                            <div className="rounded-2xl border border-white/20 bg-white/10 p-5 backdrop-blur-md">
                                <div className="flex items-baseline gap-2">
                                    <span className="text-3xl font-black text-white">₹4,999</span>
                                    <span className="text-xs font-bold text-sky-200">/month + client ad budget</span>
                                </div>
                                <div className="mt-4 space-y-2">
                                    <a
                                        href={buildAdminWhatsAppPurchaseUrl("Managed Ads Add-On", "₹4,999/month + client ad budget")}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-emerald-500 py-3 text-sm font-extrabold text-white transition hover:bg-emerald-400"
                                    >
                                        <MessageCircle className="h-4 w-4" />
                                        WhatsApp Admin for Ads Add-On
                                    </a>
                                    <Link
                                        href="/pricing"
                                        className="block text-center text-xs font-bold text-sky-200 hover:text-white"
                                    >
                                        See full Growth vs. Business Pro comparison →
                                    </Link>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* ==============================================================
                7. INTERACTIVE FAQ ACCORDION
            ============================================================== */}
            <section className="border-t border-slate-200/80 bg-[#F7F9FC] px-4 py-20 sm:px-6">
                <div className="mx-auto max-w-3xl">
                    <div className="text-center">
                        <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-blue-600">
                            Questions Answered
                        </p>
                        <h2 className="mt-2 font-display text-3xl font-bold text-slate-950 sm:text-4xl">
                            Everything you need to know
                        </h2>
                    </div>

                    <div className="mt-8 grid gap-3">
                        {faqs.map((item, idx) => {
                            const isOpen = openFaq === idx;
                            return (
                                <div
                                    key={item.q}
                                    className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs transition"
                                >
                                    <button
                                        type="button"
                                        onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                                        className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left text-sm font-bold text-slate-950 sm:text-base"
                                    >
                                        <span>{item.q}</span>
                                        <ChevronDown
                                            className={`h-5 w-5 shrink-0 text-slate-400 transition-transform duration-300 ${
                                                isOpen ? "rotate-180 text-blue-600" : ""
                                            }`}
                                        />
                                    </button>
                                    {isOpen ? (
                                        <div className="border-t border-slate-100 px-5 pb-4 pt-3 text-sm leading-6 text-slate-600">
                                            {item.a}
                                        </div>
                                    ) : null}
                                </div>
                            );
                        })}
                    </div>
                </div>
            </section>

            {/* Sticky Bottom-Right Liquid Glass CTA Pill on Scroll (Desktop) */}
            {showStickyPill ? (
                <div className="fixed bottom-6 right-24 z-40 hidden animate-[dock-rise_260ms_cubic-bezier(0.22,1,0.36,1)_both] lg:block">
                    <div className="orva-liquid-surface flex items-center gap-2 rounded-full p-1.5 pl-4 shadow-2xl">
                        <span className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                            <TrendingUp className="h-3.5 w-3.5 text-blue-600" />
                            Ready to grow with ORVA?
                        </span>
                        <Link
                            href="/auth"
                            className="orva-liquid-pill-btn inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold"
                        >
                            Start Free Trial
                            <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                    </div>
                </div>
            ) : null}
        </main>
    );
}
