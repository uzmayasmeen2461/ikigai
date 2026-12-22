import Link from "next/link";
import {
    ArrowRight,
    Briefcase,
    CheckCircle2,
    Megaphone,
    Package,
    Sparkles,
    TrendingUp,
    Wrench,
} from "lucide-react";
import { formatINR } from "../lib/pricing";
import { RazorpayPlanCheckoutButton } from "../../components/RazorpayPlanCheckoutButton";

export const metadata = {
    title: "Pricing — ORVA Growth, Business Pro & Managed Ads",
    description:
        "Transparent, budget-friendly plans: ₹1,999 One-Time Setup, ₹2,500/mo ORVA Growth, ₹4,000/mo ORVA Business Pro, and ₹4,999/mo Managed Ads Add-On.",
};

const plans = [
    {
        slug: "free-trial",
        name: "Free Trial",
        price: 0,
        period: "3 days",
        badge: "Start Free",
        description:
            "Test ORVA with your real products, studios, and AI teammates for a strict 3-day window from registration.",
        icon: Package,
        features: [
            "3-day full access from registration",
            "Upload product photos or Excel/CSV",
            "Try Reel, Carousel & Story Studios",
            "Test AI Teammates (Magic Ads & Replies)",
            "No credit card required to start",
        ],
        cta: "Start 3-Day Free Trial",
        featured: false,
    },
    {
        slug: "initial-setup",
        name: "One-Time Setup",
        price: 1999,
        period: "one-time",
        badge: "Done-For-You",
        description:
            "For busy owners who want ORVA configured cleanly from day one with their catalog, socials, and first campaign ready.",
        icon: Wrench,
        features: [
            "Complete ORVA workspace setup",
            "Excel/CSV/Tally or photo + price upload",
            "AI photo-to-product matching & cleanup",
            "Instagram & Facebook Business connection",
            "First week of ready-to-publish content prepared",
            "1-on-1 onboarding support on WhatsApp",
        ],
        cta: "Pay ₹1,999 (UPI / Card)",
        featured: false,
    },
    {
        slug: "orva-growth",
        name: "ORVA Growth",
        price: 2500,
        period: "/month",
        badge: "Most Popular",
        description:
            "Everything you need to grow your shop, boutique, salon, or brand on Instagram, Facebook & WhatsApp automatically.",
        icon: TrendingUp,
        features: [
            "AI Inventory & Universal Product Catalog",
            "Reel Studio, Carousel Studio & Story Studio",
            "24/7 Automated Instagram & Facebook Posting",
            "Upload any video or reel format for campaigns",
            "Built-in organic reach optimization on every post",
            "AI Teammates: Magic Ads Studio, ORVA Brain & 24/7 DM/Review Replies",
            "WhatsApp Offer Link Builder + iPhone & Android App",
        ],
        cta: "Pay ₹2,500/mo (UPI / Card)",
        featured: false,
    },
    {
        slug: "business-pro",
        name: "ORVA Business Pro",
        price: 4000,
        period: "/month",
        badge: "All-in-One OS",
        description:
            "Built for showrooms, hardware stores, travel/Umrah agencies & service centers — billing, CRM & full marketing in one app.",
        icon: Briefcase,
        features: [
            "Includes EVERYTHING in ORVA Growth (₹2,500 value)",
            "Per-product Cost, Profit Margin % & Split GST Billing",
            "Estimates, Quotations, Proforma & Tax Invoices",
            "Live Net Profit & Pending Receivables Dashboard",
            "Tally XML / Excel / Zoho Import + AI Bulk Photo Auto-Map",
            "1-Click Publish items straight to IG & FB + Reels",
            "Customer Order/Service Tracker & 1-Tap WhatsApp Payment/Pickup Alerts",
        ],
        cta: "Pay ₹4,000/mo (UPI / Card)",
        featured: true,
    },
];

function PlanCard({ plan }) {
    const Icon = plan.icon;
    return (
        <article
            className={[
                "flex h-full flex-col rounded-3xl border p-6 transition duration-200",
                plan.featured
                    ? "border-blue-600 bg-slate-950 text-white shadow-[0_24px_60px_rgba(27,79,216,0.28)]"
                    : "border-slate-200 bg-white text-slate-900 shadow-sm hover:border-blue-300",
            ].join(" ")}
        >
            <div className="flex items-start justify-between gap-4">
                <div
                    className={`flex h-12 w-12 items-center justify-center rounded-2xl ${
                        plan.featured ? "bg-blue-500/20 text-sky-300" : "bg-blue-50 text-blue-700"
                    }`}
                >
                    <Icon className="h-6 w-6" />
                </div>
                <span
                    className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                        plan.featured
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-blue-50 text-blue-700"
                    }`}
                >
                    {plan.badge}
                </span>
            </div>

            <h2
                className={`mt-5 text-2xl font-extrabold tracking-tight ${
                    plan.featured ? "text-white" : "text-slate-950"
                }`}
            >
                {plan.name}
            </h2>
            <p
                className={`mt-2 min-h-[72px] text-sm leading-6 ${
                    plan.featured ? "text-slate-300" : "text-slate-600"
                }`}
            >
                {plan.description}
            </p>

            <div className="mt-5 flex items-baseline gap-1.5">
                <span
                    className={`text-4xl font-black tracking-tight ${
                        plan.featured ? "text-white" : "text-slate-950"
                    }`}
                >
                    {formatINR(plan.price)}
                </span>
                <span
                    className={`text-sm font-bold ${
                        plan.featured ? "text-sky-300" : "text-slate-500"
                    }`}
                >
                    {plan.period}
                </span>
            </div>

            <ul className="mt-6 flex-1 space-y-2.5">
                {plan.features.map((feature) => (
                    <li
                        key={feature}
                        className={`flex items-start gap-2.5 text-sm font-medium leading-5 ${
                            plan.featured ? "text-slate-200" : "text-slate-700"
                        }`}
                    >
                        <CheckCircle2
                            className={`mt-0.5 h-4 w-4 shrink-0 ${
                                plan.featured ? "text-emerald-400" : "text-emerald-600"
                            }`}
                        />
                        <span>{feature}</span>
                    </li>
                ))}
            </ul>

            <div className="mt-7 space-y-2.5">
                {plan.price > 0 ? (
                    <>
                        <RazorpayPlanCheckoutButton
                            planSlug={plan.slug}
                            label={plan.cta}
                            className={
                                plan.featured
                                    ? "inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-white py-3.5 text-sm font-extrabold text-slate-950 transition hover:bg-blue-50"
                                    : "orva-liquid-pill-btn inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full py-3.5 text-sm font-extrabold"
                            }
                        />
                        <a
                            href={`https://wa.me/919281307982?text=${encodeURIComponent(`Hi ORVA Admin, I have a question about the ${plan.name} (${formatINR(plan.price)} ${plan.period}) plan.`)}`}
                            target="_blank"
                            rel="noreferrer"
                            className={`block text-center text-xs font-semibold transition ${
                                plan.featured
                                    ? "text-sky-300 hover:text-white"
                                    : "text-slate-500 hover:text-blue-700"
                            }`}
                        >
                            Or chat with ORVA Admin on WhatsApp →
                        </a>
                    </>
                ) : (
                    <Link
                        href="/auth"
                        className="inline-flex w-full items-center justify-center gap-2 rounded-full border-2 border-slate-900 bg-slate-900 py-3.5 text-sm font-extrabold text-white transition hover:bg-slate-800"
                    >
                        {plan.cta}
                        <ArrowRight className="h-4 w-4" />
                    </Link>
                )}
            </div>
        </article>
    );
}

export default function PricingPage() {
    return (
        <main className="orva-light-scope min-h-screen overflow-hidden bg-[#F7F9FC] text-slate-900">
            <section className="relative bg-[#0c1626] px-6 py-16 text-white md:px-10 md:py-20">
                <div className="relative mx-auto max-w-5xl">
                    <p className="mb-3 text-xs font-extrabold uppercase tracking-[0.2em] text-sky-400">
                        Simple, Budget-Friendly Pricing
                    </p>
                    <h1 className="max-w-4xl font-display text-4xl font-bold leading-tight text-white md:text-6xl">
                        One affordable platform instead of 4 expensive tools.
                    </h1>
                    <p className="mt-4 max-w-2xl text-base leading-7 text-slate-300">
                        Start with a strict 3-day free trial. Upgrade anytime with instant Razorpay UPI / Card checkout or talk directly with our team at +91 92813 07982.
                    </p>
                </div>
            </section>

            <section className="mx-auto max-w-7xl px-5 py-14 md:px-8 md:py-16">
                <div className="mb-10 max-w-2xl">
                    <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-blue-700">
                        Core Plans
                    </p>
                    <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-950 md:text-4xl">
                        Pick the plan that fits your business
                    </h2>
                    <p className="mt-2 text-sm leading-6 text-slate-600">
                        All prices shown are flat and transparent. Pay instantly via GPay, PhonePe, Paytm, Credit/Debit Card, or Netbanking.
                    </p>
                </div>

                <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
                    {plans.map((plan) => (
                        <PlanCard key={plan.slug} plan={plan} />
                    ))}
                </div>
            </section>

            {/* Managed Ads Add-On Banner */}
            <section className="mx-auto max-w-7xl px-5 pb-16 md:px-8">
                <div className="overflow-hidden rounded-[32px] border border-blue-200 bg-gradient-to-br from-[#0f1f40] via-[#132957] to-[#1b4fd8] p-7 text-white shadow-2xl sm:p-10">
                    <div className="grid items-center gap-8 lg:grid-cols-[1.35fr_0.85fr]">
                        <div>
                            <span className="inline-flex items-center gap-2 rounded-full bg-sky-400/20 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-sky-200">
                                <Megaphone className="h-3.5 w-3.5" />
                                Optional Managed Ads Add-On
                            </span>
                            <h2 className="mt-4 font-display text-3xl font-bold text-white sm:text-4xl">
                                Done-For-You Instagram, Facebook &amp; WhatsApp Ads
                            </h2>
                            <p className="mt-3 text-sm leading-6 text-blue-100 sm:text-base">
                                Want our team to run your paid lead campaigns end-to-end? Get full campaign setup, local audience targeting, scroll-stopping ad Reels, and daily optimization at a fraction of what agencies charge — while you pay your ad budget directly to Meta/Google with zero hidden markup.
                            </p>

                            <div className="mt-6 grid gap-3 sm:grid-cols-2">
                                {[
                                    "Lower management fee than standard ad agencies",
                                    "Instagram, Facebook, Click-to-WhatsApp & Google Ads",
                                    "Ad creatives, hooks & captions crafted from your catalog",
                                    "100% transparent — client owns & pays direct ad budget",
                                ].map((point) => (
                                    <div key={point} className="flex items-start gap-2 text-sm font-medium text-white">
                                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                                        <span>{point}</span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="rounded-3xl border border-white/20 bg-white/10 p-6 backdrop-blur-xl">
                            <p className="text-xs font-extrabold uppercase tracking-wider text-sky-200">
                                Managed Ads Management Fee
                            </p>
                            <div className="mt-2 flex items-baseline gap-2">
                                <span className="text-4xl font-black text-white">₹4,999</span>
                                <span className="text-sm font-bold text-sky-200">/month</span>
                            </div>
                            <p className="mt-1.5 text-xs font-semibold text-blue-100">
                                + Client&apos;s own direct ad budget (paid directly to Meta / Google)
                            </p>

                            <div className="mt-6 space-y-2.5">
                                <RazorpayPlanCheckoutButton
                                    planSlug="managed-ads"
                                    label="Add Managed Ads — ₹4,999/mo"
                                    className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-white py-3.5 text-sm font-extrabold text-slate-950 transition hover:bg-blue-50"
                                />
                                <a
                                    href="https://wa.me/919281307982?text=Hi%20ORVA%20Admin%2C%20I%20want%20to%20know%20more%20about%20the%20Managed%20Ads%20Add-On%20(%E2%82%B94%2C999%2Fmo)."
                                    target="_blank"
                                    rel="noreferrer"
                                    className="block text-center text-xs font-semibold text-sky-200 hover:text-white"
                                >
                                    Talk to our Ads Specialist on WhatsApp →
                                </a>
                            </div>
                        </div>
                    </div>
                </div>
            </section>
        </main>
    );
}
