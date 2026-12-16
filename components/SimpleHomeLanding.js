import Image from "next/image";
import {
    ArrowRight,
    Briefcase,
    CheckCircle2,
    Eye,
    FileSpreadsheet,
    RefreshCw,
    Send,
    Sparkles,
} from "lucide-react";
import { PwaInstallButton } from "./PwaInstallButton";

const homeVideo = {
    src: "/ikigai-explainer.mp4",
    poster: "/ikigai-explainer-poster.svg",
};

const trust = ["CSV upload if you have it", "Photos + prices if you do not", "Review before publishing", "Human help where APIs are limited"];

const heroShowcase = [
    {
        title: "Product photos + prices",
        image: "/orva-social-posts/orva-08-photo-to-inventory.png",
        alt: "ORVA turns product photos and prices into inventory",
    },
    {
        title: "Catalog and social posts",
        image: "/orva-social-posts/orva-01-inventory-to-sales.png",
        alt: "ORVA turns inventory into catalog and online sales posts",
    },
    {
        title: "Schedule growth posts",
        image: "/orva-social-posts/orva-04-growth-autopilot.png",
        alt: "ORVA Growth Autopilot schedules product posts",
    },
];

const offers = [
    {
        title: "Upload products from photos or CSV",
        detail: "Start with what you already have. ORVA builds a reviewable inventory list with product names, prices, and images.",
        image: "/orva-social-posts/orva-07-upload-inventory.png",
        alt: "Upload inventory into ORVA",
    },
    {
        title: "Preview the customer catalog",
        detail: "Check how products look on mobile before anything goes live.",
        image: "/orva-social-posts/orva-09-preview-studio.png",
        alt: "Preview ORVA mobile catalog",
    },
    {
        title: "Create captions and post content",
        detail: "Edit captions, descriptions, offers, and hashtags from your product list.",
        image: "/orva-social-posts/orva-10-social-content.png",
        alt: "Create social content with ORVA",
    },
    {
        title: "Schedule posts in Growth Autopilot",
        detail: "Plan product posts for Instagram, Facebook, and WhatsApp-ready reminders.",
        image: "/orva-social-posts/orva-04-growth-autopilot.png",
        alt: "Schedule posts with ORVA Growth Autopilot",
    },
];

const steps = [
    {
        title: "Add your products",
        detail: "Upload a CSV, or send product photos with prices so ORVA can build the inventory.",
        icon: FileSpreadsheet,
        image: "/orva-flow/add-products.png",
        alt: "Shop owner uploading product photos and a spreadsheet into an ORVA catalog",
    },
    {
        title: "Check the customer view",
        detail: "Preview a mobile catalog before anything goes live.",
        icon: Eye,
        image: "/orva-flow/customer-preview.png",
        alt: "Business owner checking a mobile product catalog preview before publishing",
    },
    {
        title: "Publish product updates",
        detail: "Send reviewed product posts to Facebook, Instagram, and WhatsApp where connected.",
        icon: Send,
        image: "/orva-flow/publish-updates.png",
        alt: "Reviewed product card being published to social and messaging channels",
    },
    {
        title: "Keep stock accurate",
        detail: "When price or stock changes, ORVA tracks what needs updating.",
        icon: RefreshCw,
        image: "/orva-flow/stock-sync.png",
        alt: "Inventory dashboard syncing stock and price updates across phone and store screens",
    },
];

function FlowVisual({ step, index }) {
    return (
        <div className="relative overflow-hidden rounded-2xl border border-[rgba(216,226,234,0.9)] bg-white shadow-[0_18px_45px_rgba(15,25,35,0.08)]">
            <div className="relative aspect-square overflow-hidden bg-[var(--accent-light)]">
                <Image
                    src={step.image}
                    alt={step.alt}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 280px"
                    className="object-cover transition duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(15,25,35,0)_55%,rgba(15,25,35,0.22))]" />
            </div>
            <span className="sr-only">Step {index + 1}</span>
        </div>
    );
}

const homePricingPlans = [
    {
        name: "Free Trial",
        price: "₹0",
        period: "3 days",
        badge: "Start free",
        description: "Test product uploads, AI inventory, and social studios for 3 days from registration.",
        features: [
            "3-day free trial from signup",
            "Mobile photo upload + crop",
            "Reel, Carousel & Story Studios",
            "Contact Admin (+91 92813 07982) after trial",
        ],
        cta: "Start 3-Day Free Trial",
        href: "/auth",
    },
    {
        name: "Initial Setup",
        price: "₹2,000",
        period: "one-time",
        badge: "Most popular",
        description: "Complete ORVA workspace setup, AI inventory matching, and catalog preview.",
        features: [
            "Inventory list or photo onboarding",
            "AI titles, descriptions & captions",
            "Instagram, Facebook & WhatsApp setup",
            "Store preview workspace",
        ],
        cta: "Start Setup",
        href: "/auth",
    },
    {
        name: "Catalog Management",
        price: "₹7,000",
        period: "/3 months",
        badge: "Assisted",
        description: "Ongoing WhatsApp catalog management and specialist social channel support.",
        features: [
            "WhatsApp catalog management",
            "Regular IG & FB update support",
            "Monthly catalog cleanup",
            "Dedicated specialist support",
        ],
        cta: "Choose Managed",
        href: "/pricing",
    },
    {
        name: "Advanced Automation",
        price: "₹15,000",
        period: "/3 months",
        badge: "Growth",
        description: "Automated campaign scheduling, 24/7 IG & FB auto-posting, and priority support.",
        features: [
            "24/7 auto-posting pipeline",
            "Marketing Content campaigns (any video)",
            "Automated messaging workflows",
            "Priority publishing support",
        ],
        cta: "Explore Automation",
        href: "/pricing",
    },
    {
        name: "ORVA Business Pro",
        price: "₹30,000",
        period: "all-in-one",
        badge: "Business Pro",
        featured: true,
        description: "Complete showroom & service OS — per-item margin + GST billing, Tally/Zoho sync, CRM reminders & full ORVA marketing.",
        features: [
            "Per-product Profit Margin % + split GST billing",
            "Estimates, Quotations, Proforma & Tax Invoices",
            "Tally XML & Zoho/Excel import-export",
            "Overdue payment & uncollected pickup WhatsApp alerts",
            "Includes full ORVA IG & FB marketing studios",
        ],
        cta: "Request Business Pro",
        href: "https://wa.me/919281307982?text=Hi%20ORVA%20Admin%2C%20I%20am%20interested%20in%20ORVA%20Business%20Pro%20(%E2%82%B930%2C000).",
        external: true,
    },
];

export function SimpleHomeLanding() {
    return (
        <main className="gradient-page overflow-hidden">
            <section className="hero-section px-6 py-16 md:px-10 md:py-24">
                <div className="hero-grid-bg" />
                <div
                    aria-hidden="true"
                    className="liquid-orb pointer-events-none absolute -left-24 top-8 h-80 w-80 rounded-full bg-blue-500/20 blur-3xl"
                />
                <div
                    aria-hidden="true"
                    className="liquid-orb-delayed pointer-events-none absolute -right-24 bottom-4 h-96 w-96 rounded-full bg-sky-400/15 blur-3xl"
                />
                <div className="relative mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[1fr_0.84fr]">
                    <div className="animate-fade-up">
                        <p className="mb-4 text-xs font-extrabold uppercase tracking-[0.2em] text-[#7BA7F0]">
                            For local shops, boutiques, kitchens, and catalog sellers
                        </p>
                        <h1 className="hero-h1 max-w-4xl md:text-6xl">
                            Upload photos from your phone.<br />
                            <span className="bg-gradient-to-r from-[#7ba7f0] via-[#93c5fd] to-[#5eead4] bg-clip-text text-transparent">
                                AI inventory to IG &amp; FB.
                            </span>
                        </h1>
                        <p className="hero-sub max-w-xl text-white/65">
                            ORVA turns mobile product photos or CSVs into an AI-generated inventory list, clean digital catalog, and ready-to-publish posts for Instagram, Facebook, and WhatsApp.
                        </p>

                        <div className="mb-12 flex flex-col gap-3 sm:flex-row sm:items-start">
                            <a href="/auth" className="btn-liquid py-3.5 text-base">
                                Start ORVA
                                <ArrowRight className="h-4 w-4" />
                            </a>
                            <PwaInstallButton />
                        </div>

                        <div className="stats-strip backdrop-blur-md">
                            {[
                                ["2", "Ways to start"],
                                ["3", "Social channels"],
                                ["1-tap", "Mobile install"],
                            ].map(([value, label]) => (
                                <div key={label} className="stats-cell">
                                    <div className="stats-n">{value}</div>
                                    <div className="stats-l text-white/50">{label}</div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="premium-stage animate-fade-up-delay">
                        <div className="premium-float overflow-hidden rounded-3xl border border-white/15 bg-white/[0.07] p-3.5 shadow-[0_32px_90px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.22)] backdrop-blur-xl">
                            <div className="grid gap-3 sm:grid-cols-[0.86fr_1fr]">
                                <div className="grid gap-3">
                                    {heroShowcase.slice(0, 2).map((item) => (
                                        <div key={item.title} className="group relative overflow-hidden rounded-2xl border border-white/12 bg-white/10">
                                            <Image
                                                src={item.image}
                                                alt={item.alt}
                                                width={420}
                                                height={420}
                                                sizes="(max-width: 640px) 44vw, 220px"
                                                className="aspect-square w-full object-cover transition duration-500 group-hover:scale-105"
                                            />
                                            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 to-transparent px-3 pb-3 pt-10">
                                                <p className="text-xs font-bold text-white">{item.title}</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                <div className="group relative overflow-hidden rounded-2xl border border-white/12 bg-white/10">
                                    <Image
                                        src={heroShowcase[2].image}
                                        alt={heroShowcase[2].alt}
                                        width={560}
                                        height={560}
                                        priority
                                        sizes="(max-width: 640px) 50vw, 300px"
                                        className="h-full min-h-[280px] w-full object-cover transition duration-500 group-hover:scale-105"
                                    />
                                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 to-transparent px-4 pb-4 pt-16">
                                        <p className="text-lg font-bold leading-tight text-white">Photos become ready-to-export posts</p>
                                        <p className="mt-1 text-xs leading-5 text-white/75">Upload on mobile, review AI inventory, export to Instagram &amp; Facebook.</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            <section className="border-b border-[var(--border)] bg-white">
                <div className="mx-auto max-w-6xl px-6 py-16 md:px-10">
                    <div className="max-w-3xl">
                        <p className="section-tag">What ORVA does</p>
                        <h2 className="mt-2 text-4xl font-bold text-[var(--ink)]">A product-selling workspace, shown step by step.</h2>
                    </div>
                    <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                        {offers.map((item) => (
                            <article key={item.title} className="interactive-tile overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[0_18px_50px_rgba(15,25,35,0.08)]">
                                <div className="relative aspect-square overflow-hidden bg-white">
                                    <Image
                                        src={item.image}
                                        alt={item.alt}
                                        fill
                                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 280px"
                                        className="object-cover transition duration-500 hover:scale-105"
                                    />
                                </div>
                                <div className="p-5">
                                    <h3 className="text-lg font-bold leading-tight text-[var(--ink)]">{item.title}</h3>
                                    <p className="mt-2 text-sm leading-6 text-[var(--mid)]">{item.detail}</p>
                                </div>
                            </article>
                        ))}
                    </div>
                </div>
            </section>

            <section className="border-b border-[var(--border)] bg-white">
                <div className="mx-auto max-w-5xl px-6 py-16 md:px-10">
                    <div className="glass-panel overflow-hidden rounded-2xl p-3">
                        <video
                            className="block aspect-video w-full rounded-xl bg-[var(--ink)] object-cover"
                            src={homeVideo.src}
                            poster={homeVideo.poster}
                            controls
                            playsInline
                            preload="metadata"
                        />
                    </div>
                </div>
            </section>

            <section className="border-b border-[var(--border)] bg-[var(--surface)]">
                <div className="mx-auto max-w-5xl px-6 py-16 md:px-10">
                    <p className="section-tag">How it works</p>
                    <h2 className="mt-2 text-4xl font-bold text-[var(--ink)]">A simple flow business owners understand</h2>
                    <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                        {steps.map((step, index) => (
                            <article key={step.title} className="interactive-tile group relative rounded-2xl border border-[var(--border)] bg-white p-4 shadow-[0_20px_60px_rgba(15,25,35,0.08)]">
                                <FlowVisual step={step} index={index} />
                                <p className="mt-5 text-xs font-bold uppercase tracking-[0.18em] text-[var(--accent)]">Step 0{index + 1}</p>
                                <h3 className="mt-2 text-xl font-bold leading-tight text-[var(--ink)]">{step.title}</h3>
                                <p className="mt-2 text-sm font-light leading-6 text-[var(--mid)]">{step.detail}</p>
                                {index < steps.length - 1 ? (
                                    <div className="pointer-events-none absolute -right-5 top-[38%] z-20 hidden h-10 w-10 items-center justify-center rounded-full border border-[rgba(27,79,216,0.16)] bg-white text-[var(--accent)] shadow-[0_14px_34px_rgba(15,25,35,0.12)] lg:flex">
                                        <ArrowRight className="h-5 w-5" />
                                    </div>
                                ) : null}
                            </article>
                        ))}
                    </div>
                </div>
            </section>

            <section id="pricing" className="border-b border-[var(--border)] bg-white">
                <div className="mx-auto max-w-6xl px-6 py-16 md:px-10">
                    <div className="max-w-3xl">
                        <p className="section-tag">Pricing</p>
                        <h2 className="mt-2 text-4xl font-bold text-[var(--ink)]">Simple, transparent plans for every stage of your business.</h2>
                        <p className="mt-2 text-sm leading-6 text-[var(--mid)]">
                            Start with a strict 3-day free trial, grow with automated Instagram &amp; Facebook publishing, or unlock the complete all-in-one ORVA Business Pro suite.
                        </p>
                    </div>

                    <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                        {homePricingPlans.map((plan) => (
                            <article
                                key={plan.name}
                                className={`interactive-tile flex h-full flex-col rounded-3xl border p-6 transition ${
                                    plan.featured
                                        ? "border-blue-600 bg-gradient-to-b from-slate-950 via-blue-950 to-slate-900 text-white shadow-[0_24px_60px_rgba(27,79,216,0.28)] sm:col-span-2 lg:col-span-1"
                                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] shadow-sm"
                                }`}
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
                                        plan.featured ? "bg-blue-500/20 text-blue-200" : "bg-blue-50 text-blue-700"
                                    }`}>
                                        {plan.featured ? <Briefcase className="h-3.5 w-3.5" /> : null}
                                        {plan.badge}
                                    </span>
                                    <span className={`text-xs font-bold ${plan.featured ? "text-emerald-300" : "text-[var(--muted)]"}`}>
                                        {plan.period}
                                    </span>
                                </div>

                                <h3 className={`mt-4 text-xl font-extrabold ${plan.featured ? "text-white" : "text-[var(--ink)]"}`}>
                                    {plan.name}
                                </h3>
                                <p className={`mt-2 text-sm leading-6 ${plan.featured ? "text-slate-300" : "text-[var(--mid)]"}`}>
                                    {plan.description}
                                </p>

                                <p className={`mt-5 text-3xl font-black tracking-tight ${plan.featured ? "text-white" : "text-[var(--ink)]"}`}>
                                    {plan.price}
                                </p>

                                <ul className="mt-5 flex-1 space-y-2.5 text-sm">
                                    {plan.features.map((feat) => (
                                        <li key={feat} className={`flex items-start gap-2 ${plan.featured ? "text-slate-200" : "text-[var(--ink3)]"}`}>
                                            <CheckCircle2 className={`mt-0.5 h-4 w-4 shrink-0 ${plan.featured ? "text-emerald-400" : "text-[var(--accent)]"}`} />
                                            <span>{feat}</span>
                                        </li>
                                    ))}
                                </ul>

                                <a
                                    href={plan.href}
                                    target={plan.external ? "_blank" : undefined}
                                    rel={plan.external ? "noreferrer" : undefined}
                                    className={`mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-extrabold transition ${
                                        plan.featured
                                            ? "bg-white text-blue-950 hover:bg-blue-50"
                                            : "btn-liquid"
                                    }`}
                                >
                                    {plan.cta}
                                    <ArrowRight className="h-4 w-4" />
                                </a>
                            </article>
                        ))}
                    </div>
                </div>
            </section>

            <section className="bg-white">
                <div className="mx-auto grid max-w-5xl gap-10 px-6 py-16 md:grid-cols-[1fr_0.7fr] md:items-center md:px-10">
                    <div>
                        <p className="section-tag">Start simple</p>
                        <h2 className="mt-2 text-4xl font-bold text-[var(--ink)]">Built for businesses that sell products, with or without a spreadsheet.</h2>
                        <p className="mt-3 text-sm font-light leading-6 text-[var(--mid)]">ORVA is not a complicated ERP. It is a practical workspace for shops that need product catalogs, social posts, and stock updates to stay consistent online. If you only have photos and prices, ORVA can help create the inventory first.</p>
                        <div className="mt-7 grid gap-2 sm:grid-cols-2">
                            {trust.map((item) => (
                                <p key={item} className="flex items-center gap-2 text-sm font-semibold text-[var(--ink3)]">
                                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                                    {item}
                                </p>
                            ))}
                        </div>
                    </div>
                    <div className="interactive-tile rounded-3xl border border-[var(--border)] bg-[linear-gradient(180deg,var(--white),var(--surface))] p-7 shadow-[var(--shadow-soft)]">
                        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-light)] text-[var(--accent)]">
                            <Sparkles className="h-6 w-6" />
                        </div>
                        <p className="mt-4 text-lg font-bold text-[var(--ink)]">No inventory list? We can build it.</p>
                        <p className="mt-2 text-sm leading-6 text-[var(--mid)]">Send product or shelf photos with prices and stock notes from your phone. ORVA creates clean product records that can be previewed and exported to Instagram, Facebook, and WhatsApp.</p>
                        <a href="/auth" className="btn-liquid mt-6">
                            Open ORVA
                            <ArrowRight className="h-4 w-4" />
                        </a>
                    </div>
                </div>
            </section>
        </main>
    );
}
