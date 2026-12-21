"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
    ArrowRight,
    BrainCircuit,
    Check,
    Copy,
    ExternalLink,
    Loader2,
    Megaphone,
    MessageSquareHeart,
    Send,
    Sparkles,
    Tag,
    Wand2,
} from "lucide-react";
import { supabase } from "../../app/lib/supabase";
import { OrvaCosmicGlacierBackdrop } from "../OrvaCosmicGlacierBackdrop";

const teammateTabs = [
    {
        id: "ads",
        label: "Magic Ads Studio",
        badge: "Meta & Google",
        icon: Megaphone,
        gradient: "from-blue-600 to-cyan-500",
        subtitle: "Generate 3 scroll-stopping ad angles, targeting & budget splits from your catalog.",
    },
    {
        id: "replies",
        label: "Social & Review Replies",
        badge: "24/7 Responder",
        icon: MessageSquareHeart,
        gradient: "from-emerald-600 to-teal-500",
        subtitle: "Paste any IG DM, comment, WhatsApp inquiry, or Google review for 3 instant replies.",
    },
    {
        id: "brain",
        label: "ORVA Brain",
        badge: "Ask Anything",
        icon: BrainCircuit,
        gradient: "from-indigo-600 to-blue-600",
        subtitle: "Reads your live ORVA catalog to recommend high-impact posts, offers & broadcasts.",
    },
    {
        id: "offer",
        label: "WhatsApp Offer Builder",
        badge: "Instant Link",
        icon: Tag,
        gradient: "from-slate-800 to-blue-700",
        subtitle: "Create a ready-to-forward WhatsApp broadcast, Story overlay & 1-tap wa.me order link.",
    },
];

const quickBrainPrompts = [
    "Which 3 products from my catalog should I promote this weekend?",
    "Build a 3-step festive sale plan for Instagram & WhatsApp",
    "Give me a zero-budget repeat-customer campaign for past buyers",
];

export function AiTeammatesHub() {
    const searchParams = useSearchParams();
    const initialTab = searchParams?.get("tab");

    const [activeTab, setActiveTab] = useState(
        ["ads", "replies", "brain", "offer"].includes(initialTab) ? initialTab : "ads"
    );
    const [products, setProducts] = useState([]);
    const [loadingCatalog, setLoadingCatalog] = useState(true);
    const [selectedProductId, setSelectedProductId] = useState("");
    const [language, setLanguage] = useState("English");

    // Ads inputs
    const [offerText, setOfferText] = useState("");
    const [goal, setGoal] = useState("WhatsApp Leads");
    const [budget, setBudget] = useState("₹500/day");
    const [city, setCity] = useState("Hyderabad");

    // Replies inputs
    const [channel, setChannel] = useState("Instagram DM");
    const [tone, setTone] = useState("Warm & Helpful");
    const [customerMessage, setCustomerMessage] = useState("");

    // Brain inputs
    const [question, setQuestion] = useState("");

    // Offer inputs
    const [discountNote, setDiscountNote] = useState("Flat 15% off this week");
    const [whatsappNumber, setWhatsappNumber] = useState("");

    const [running, setRunning] = useState(false);
    const [error, setError] = useState("");
    const [resultsByTab, setResultsByTab] = useState({});
    const [copiedKey, setCopiedKey] = useState("");

    useEffect(() => {
        if (["ads", "replies", "brain", "offer"].includes(initialTab)) {
            setActiveTab(initialTab);
        }
    }, [initialTab]);

    useEffect(() => {
        let active = true;
        async function loadCatalog() {
            setLoadingCatalog(true);
            try {
                const { data: authData } = await supabase.auth.getUser();
                const userId = authData?.user?.id;
                if (!userId) return;

                const { data: rows } = await supabase
                    .from("products")
                    .select("id, name, title, price, category")
                    .or(`user_id.eq.${userId},client_id.eq.${userId}`)
                    .order("created_at", { ascending: false })
                    .limit(40);

                if (active && rows) {
                    const mapped = rows.map((r) => ({
                        id: String(r.id),
                        name: r.name || r.title || "Product",
                        price: Number(r.price || 0),
                        category: r.category || "General",
                    }));
                    setProducts(mapped);
                    if (mapped.length > 0) setSelectedProductId(mapped[0].id);
                }
            } catch {
                // non-fatal
            } finally {
                if (active) setLoadingCatalog(false);
            }
        }
        loadCatalog();
        return () => {
            active = false;
        };
    }, []);

    async function copyText(key, text) {
        try {
            await navigator.clipboard.writeText(text);
            setCopiedKey(key);
            window.setTimeout(() => setCopiedKey(""), 2000);
        } catch {
            // ignore
        }
    }

    async function runTeammate(overrideQuestion) {
        setRunning(true);
        setError("");
        try {
            const { data: sessionData } = await supabase.auth.getSession();
            const accessToken = sessionData?.session?.access_token;

            const payload = {
                mode: activeTab,
                productId: selectedProductId,
                language,
                offerText,
                goal,
                budget,
                city,
                channel,
                tone,
                customerMessage,
                question: typeof overrideQuestion === "string" ? overrideQuestion : question,
                discountNote,
                whatsappNumber,
            };

            const res = await fetch("/api/ai-teammates/run", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
                },
                body: JSON.stringify(payload),
            });

            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                throw new Error(data.error || "Could not run AI teammate right now.");
            }

            setResultsByTab((prev) => ({
                ...prev,
                [activeTab]: data,
            }));
        } catch (err) {
            setError(err.message || "Something went wrong.");
        } finally {
            setRunning(false);
        }
    }

    const currentMeta = teammateTabs.find((t) => t.id === activeTab) || teammateTabs[0];
    const currentOutput = resultsByTab[activeTab]?.result || null;

    return (
        <div className="mx-auto max-w-[1380px] space-y-6 pb-14">
            {/* Liquid Glass Header Strip */}
            <div className="orva-liquid-surface relative overflow-hidden rounded-[28px] p-5 sm:p-7">
                <OrvaCosmicGlacierBackdrop variant="light" className="opacity-65" />
                <div
                    aria-hidden="true"
                    className="orva-orb-a pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-blue-500/15 blur-3xl"
                />
                <div className="relative flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                        <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1b4fd8] via-[#2563eb] to-[#0ea5e9] text-white shadow-lg shadow-blue-600/30">
                            <BrainCircuit className="h-7 w-7" />
                        </div>
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                                    {loadingCatalog
                                        ? "Syncing catalog..."
                                        : `${products.length} catalog item${products.length === 1 ? "" : "s"} connected`}
                                </span>
                                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700">
                                    Human-Approved AI
                                </span>
                            </div>
                            <h2 className="mt-1.5 font-display text-xl font-bold text-[var(--ink)] sm:text-2xl">
                                {currentMeta.label}
                            </h2>
                            <p className="text-sm text-[var(--mid)]">{currentMeta.subtitle}</p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <label className="text-xs font-bold text-[var(--mid)]" htmlFor="ai-lang">
                            Language
                        </label>
                        <select
                            id="ai-lang"
                            value={language}
                            onChange={(e) => setLanguage(e.target.value)}
                            className="rounded-xl border border-[var(--border)] bg-[var(--white)] px-3 py-2 text-xs font-bold text-[var(--ink)]"
                        >
                            <option value="English">English</option>
                            <option value="Hinglish">Hinglish</option>
                            <option value="Hindi">Hindi</option>
                        </select>
                    </div>
                </div>

                {/* 4 Liquid Teammate Selector Pills */}
                <div className="relative mt-6 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                    {teammateTabs.map((tab) => {
                        const Icon = tab.icon;
                        const active = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => {
                                    setActiveTab(tab.id);
                                    setError("");
                                }}
                                className={`orva-specular-card flex cursor-pointer items-center gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                                    active
                                        ? "border-blue-500 bg-blue-600 text-white shadow-lg shadow-blue-600/25"
                                        : "border-[var(--border)] bg-[var(--white)] text-[var(--ink)] hover:border-blue-300"
                                }`}
                            >
                                <div
                                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                                        active
                                            ? "bg-white/20 text-white"
                                            : `bg-gradient-to-br ${tab.gradient} text-white`
                                    }`}
                                >
                                    <Icon className="h-5 w-5" />
                                </div>
                                <div className="min-w-0">
                                    <p className="truncate text-sm font-bold">{tab.label}</p>
                                    <p
                                        className={`text-[11px] font-semibold ${
                                            active ? "text-blue-100" : "text-[var(--mid)]"
                                        }`}
                                    >
                                        {tab.badge}
                                    </p>
                                </div>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Main 2-Column Workspace */}
            <div className="grid gap-6 lg:grid-cols-[400px_1fr]">
                {/* Left Input Control Panel */}
                <div className="rounded-[26px] border border-[var(--border)] bg-[var(--white)] p-5 shadow-[var(--shadow-soft)] sm:p-6">
                    <h3 className="text-base font-bold text-[var(--ink)]">Configure Your Teammate</h3>
                    <p className="mt-1 text-xs text-[var(--mid)]">
                        Give quick details below and let ORVA draft everything for your approval.
                    </p>

                    <div className="mt-5 space-y-4">
                        {activeTab !== "brain" ? (
                            <div>
                                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[var(--mid)]">
                                    Pick a Product from Your Catalog
                                </label>
                                <select
                                    value={selectedProductId}
                                    onChange={(e) => setSelectedProductId(e.target.value)}
                                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm font-medium text-[var(--ink)]"
                                >
                                    <option value="">Custom offer / general business</option>
                                    {products.map((p) => (
                                        <option key={p.id} value={p.id}>
                                            {p.name} {p.price ? `— ₹${p.price.toLocaleString("en-IN")}` : ""}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        ) : null}

                        {/* ADS INPUTS */}
                        {activeTab === "ads" ? (
                            <>
                                <div>
                                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[var(--mid)]">
                                        Offer / Service Details (Optional)
                                    </label>
                                    <input
                                        type="text"
                                        value={offerText}
                                        onChange={(e) => setOfferText(e.target.value)}
                                        placeholder="e.g., Festive 20% off on Bosch drills or Umrah Group Package"
                                        className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--ink)]"
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[var(--mid)]">
                                            Campaign Goal
                                        </label>
                                        <select
                                            value={goal}
                                            onChange={(e) => setGoal(e.target.value)}
                                            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm font-medium text-[var(--ink)]"
                                        >
                                            <option value="WhatsApp Leads">WhatsApp Leads</option>
                                            <option value="Instagram DMs">Instagram DMs</option>
                                            <option value="Store / Showroom Visits">Showroom Visits</option>
                                            <option value="Festival Sale">Festival Sale</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[var(--mid)]">
                                            Daily Budget
                                        </label>
                                        <select
                                            value={budget}
                                            onChange={(e) => setBudget(e.target.value)}
                                            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm font-medium text-[var(--ink)]"
                                        >
                                            <option value="₹300/day">₹300 / day</option>
                                            <option value="₹500/day">₹500 / day</option>
                                            <option value="₹1,000/day">₹1,000 / day</option>
                                            <option value="₹2,000/day">₹2,000 / day</option>
                                        </select>
                                    </div>
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[var(--mid)]">
                                        Target City / Area
                                    </label>
                                    <input
                                        type="text"
                                        value={city}
                                        onChange={(e) => setCity(e.target.value)}
                                        placeholder="e.g., Hyderabad, Mumbai, Bengaluru"
                                        className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--ink)]"
                                    />
                                </div>
                            </>
                        ) : null}

                        {/* REPLIES INPUTS */}
                        {activeTab === "replies" ? (
                            <>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[var(--mid)]">
                                            Channel
                                        </label>
                                        <select
                                            value={channel}
                                            onChange={(e) => setChannel(e.target.value)}
                                            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm font-medium text-[var(--ink)]"
                                        >
                                            <option value="Instagram DM">Instagram DM</option>
                                            <option value="Facebook Comment">Facebook Comment</option>
                                            <option value="WhatsApp Inquiry">WhatsApp Inquiry</option>
                                            <option value="Google Review">Google Review</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[var(--mid)]">
                                            Reply Tone
                                        </label>
                                        <select
                                            value={tone}
                                            onChange={(e) => setTone(e.target.value)}
                                            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm font-medium text-[var(--ink)]"
                                        >
                                            <option value="Warm & Helpful">Warm &amp; Helpful</option>
                                            <option value="Sales Closer">Sales Closer</option>
                                            <option value="Professional">Professional</option>
                                            <option value="Hinglish Friendly">Hinglish Friendly</option>
                                        </select>
                                    </div>
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[var(--mid)]">
                                        Paste Customer Message or Review
                                    </label>
                                    <textarea
                                        rows={4}
                                        value={customerMessage}
                                        onChange={(e) => setCustomerMessage(e.target.value)}
                                        placeholder="e.g., Price please? Do you deliver to Banjara Hills today? OR paste a 3-star review..."
                                        className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--ink)]"
                                    />
                                </div>
                            </>
                        ) : null}

                        {/* BRAIN INPUTS */}
                        {activeTab === "brain" ? (
                            <>
                                <div>
                                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[var(--mid)]">
                                        Ask Your ORVA Marketing Brain
                                    </label>
                                    <textarea
                                        rows={4}
                                        value={question}
                                        onChange={(e) => setQuestion(e.target.value)}
                                        placeholder="e.g., What should I promote this weekend to get more WhatsApp inquiries from my current stock?"
                                        className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--ink)]"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--mid)]">
                                        One-tap ideas:
                                    </p>
                                    {quickBrainPrompts.map((prompt) => (
                                        <button
                                            key={prompt}
                                            type="button"
                                            onClick={() => {
                                                setQuestion(prompt);
                                                runTeammate(prompt);
                                            }}
                                            className="block w-full cursor-pointer rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-left text-xs font-semibold text-[var(--ink)] transition hover:border-blue-400 hover:bg-blue-50/60"
                                        >
                                            “{prompt}”
                                        </button>
                                    ))}
                                </div>
                            </>
                        ) : null}

                        {/* WHATSAPP OFFER BUILDER INPUTS */}
                        {activeTab === "offer" ? (
                            <>
                                <div>
                                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[var(--mid)]">
                                        Offer / Discount Highlight
                                    </label>
                                    <input
                                        type="text"
                                        value={discountNote}
                                        onChange={(e) => setDiscountNote(e.target.value)}
                                        placeholder="e.g., Flat 15% off + free local delivery"
                                        className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--ink)]"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[var(--mid)]">
                                        Your WhatsApp Number (for 1-tap order link)
                                    </label>
                                    <input
                                        type="tel"
                                        value={whatsappNumber}
                                        onChange={(e) => setWhatsappNumber(e.target.value)}
                                        placeholder="e.g., 919281307982"
                                        className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--ink)]"
                                    />
                                </div>
                            </>
                        ) : null}

                        {error ? (
                            <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                                {error}
                            </p>
                        ) : null}

                        <button
                            type="button"
                            onClick={() => runTeammate()}
                            disabled={running}
                            className="orva-liquid-pill-btn flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-5 text-sm font-bold disabled:opacity-60"
                        >
                            {running ? (
                                <>
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    ORVA AI Teammate is working...
                                </>
                            ) : (
                                <>
                                    <Wand2 className="h-4 w-4" />
                                    Generate with {currentMeta.label}
                                </>
                            )}
                        </button>
                    </div>
                </div>

                {/* Right Live Output Stage */}
                <div className="rounded-[26px] border border-[var(--border)] bg-[var(--white)] p-5 shadow-[var(--shadow-soft)] sm:p-7">
                    {!currentOutput && !running ? (
                        <div className="flex h-full min-h-[340px] flex-col items-center justify-center text-center">
                            <div className="relative flex h-20 w-20 items-center justify-center">
                                <span className="orva-pulse-halo absolute inset-0 rounded-full bg-blue-500/15" />
                                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                                    <Sparkles className="h-8 w-8" />
                                </div>
                            </div>
                            <h3 className="mt-5 font-display text-xl font-bold text-[var(--ink)]">
                                Ready when you are
                            </h3>
                            <p className="mt-2 max-w-md text-sm leading-6 text-[var(--mid)]">
                                Choose your product or type a quick prompt on the left, then tap{" "}
                                <strong>Generate</strong>. Your AI teammate proposes ready-to-use campaigns &amp; replies — you approve everything.
                            </p>
                        </div>
                    ) : null}

                    {running ? (
                        <div className="flex h-full min-h-[340px] flex-col items-center justify-center text-center">
                            <div className="relative flex h-24 w-24 items-center justify-center">
                                <span className="orva-pulse-halo absolute inset-0 rounded-full bg-blue-500/25" />
                                <span
                                    className="orva-pulse-halo absolute inset-3 rounded-full bg-cyan-400/25"
                                    style={{ animationDelay: "0.7s" }}
                                />
                                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white shadow-lg">
                                    <BrainCircuit className="h-8 w-8 animate-pulse" />
                                </div>
                            </div>
                            <p className="mt-5 font-display text-lg font-bold text-[var(--ink)]">
                                Analyzing your catalog &amp; crafting results...
                            </p>
                            <p className="mt-1 text-xs text-[var(--mid)]">Usually takes 4–8 seconds</p>
                        </div>
                    ) : null}

                    {/* RENDER ADS RESULTS */}
                    {!running && currentOutput && activeTab === "ads" ? (
                        <div className="space-y-5 animate-[dock-rise_280ms_cubic-bezier(0.22,1,0.36,1)_both]">
                            <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4">
                                <p className="text-sm font-bold text-blue-950">{currentOutput.summary}</p>
                                {currentOutput.budgetSplit ? (
                                    <p className="mt-1 text-xs font-semibold text-blue-700">
                                        Recommended Split: {currentOutput.budgetSplit}
                                    </p>
                                ) : null}
                            </div>

                            <div className="grid gap-4">
                                {(currentOutput.angles || []).map((angle, idx) => {
                                    const fullCopy = `${angle.hook}\n\n${angle.primaryCopy}\n\nHeadline: ${angle.headline}\nCTA: ${angle.cta}\nTargeting: ${angle.targeting}`;
                                    const key = `ad-${idx}`;
                                    return (
                                        <div
                                            key={key}
                                            className="orva-specular-card rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"
                                        >
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800">
                                                    {angle.title}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => copyText(key, fullCopy)}
                                                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-blue-700"
                                                >
                                                    {copiedKey === key ? (
                                                        <>
                                                            <Check className="h-3.5 w-3.5 text-emerald-300" />
                                                            Copied!
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Copy className="h-3.5 w-3.5" />
                                                            Copy Full Ad Kit
                                                        </>
                                                    )}
                                                </button>
                                            </div>

                                            <p className="mt-3 text-sm font-bold text-[var(--ink)]">
                                                Hook: “{angle.hook}”
                                            </p>
                                            <p className="mt-2 whitespace-pre-line text-sm leading-6 text-[var(--mid)]">
                                                {angle.primaryCopy}
                                            </p>

                                            <div className="mt-4 grid gap-2 rounded-xl border border-[var(--border)] bg-[var(--white)] p-3 text-xs sm:grid-cols-2">
                                                <div>
                                                    <span className="font-bold text-[var(--mid)]">Headline: </span>
                                                    <span className="font-semibold text-[var(--ink)]">{angle.headline}</span>
                                                </div>
                                                <div>
                                                    <span className="font-bold text-[var(--mid)]">CTA Button: </span>
                                                    <span className="font-semibold text-blue-700">{angle.cta}</span>
                                                </div>
                                                <div className="sm:col-span-2">
                                                    <span className="font-bold text-[var(--mid)]">Targeting: </span>
                                                    <span className="text-[var(--ink)]">{angle.targeting}</span>
                                                </div>
                                                {angle.googleKeywords?.length ? (
                                                    <div className="sm:col-span-2">
                                                        <span className="font-bold text-[var(--mid)]">Google Search Keywords: </span>
                                                        <span className="text-[var(--ink)]">
                                                            {angle.googleKeywords.join(" · ")}
                                                        </span>
                                                    </div>
                                                ) : null}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                                <span className="text-xs font-semibold text-[var(--mid)]">
                                    Want to turn this offer into a video Reel or Carousel right away?
                                </span>
                                <div className="flex gap-2">
                                    <Link
                                        href="/dashboard/reel-studio"
                                        className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
                                    >
                                        Open Reel Studio
                                        <ArrowRight className="h-3.5 w-3.5" />
                                    </Link>
                                </div>
                            </div>
                        </div>
                    ) : null}

                    {/* RENDER REPLIES RESULTS */}
                    {!running && currentOutput && activeTab === "replies" ? (
                        <div className="space-y-4 animate-[dock-rise_280ms_cubic-bezier(0.22,1,0.36,1)_both]">
                            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
                                <p className="text-sm font-bold text-emerald-950">{currentOutput.summary}</p>
                                {currentOutput.nextStepTip ? (
                                    <p className="mt-1 text-xs font-medium text-emerald-800">
                                        Pro Tip: {currentOutput.nextStepTip}
                                    </p>
                                ) : null}
                            </div>

                            {(currentOutput.replies || []).map((reply, idx) => {
                                const key = `reply-${idx}`;
                                return (
                                    <div
                                        key={key}
                                        className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                                                {reply.label}
                                            </span>
                                            <div className="flex gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => copyText(key, reply.text)}
                                                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-blue-700"
                                                >
                                                    {copiedKey === key ? (
                                                        <>
                                                            <Check className="h-3.5 w-3.5 text-emerald-300" />
                                                            Copied!
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Copy className="h-3.5 w-3.5" />
                                                            Copy Reply
                                                        </>
                                                    )}
                                                </button>
                                                <a
                                                    href={`https://wa.me/?text=${encodeURIComponent(reply.text)}`}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                                                >
                                                    <Send className="h-3.5 w-3.5" />
                                                    WhatsApp
                                                </a>
                                            </div>
                                        </div>
                                        <p className="mt-3 whitespace-pre-line text-sm leading-6 text-[var(--ink)]">
                                            {reply.text}
                                        </p>
                                    </div>
                                );
                            })}
                        </div>
                    ) : null}

                    {/* RENDER BRAIN RESULTS */}
                    {!running && currentOutput && activeTab === "brain" ? (
                        <div className="space-y-4 animate-[dock-rise_280ms_cubic-bezier(0.22,1,0.36,1)_both]">
                            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4">
                                <p className="text-sm font-bold text-indigo-950">{currentOutput.summary}</p>
                            </div>

                            {(currentOutput.actionCards || []).map((card, idx) => {
                                const key = `brain-${idx}`;
                                return (
                                    <div
                                        key={key}
                                        className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-800">
                                                    {card.channel}
                                                </span>
                                                {card.impact ? (
                                                    <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                                                        {card.impact}
                                                    </span>
                                                ) : null}
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => copyText(key, card.readyCopy)}
                                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-blue-700"
                                            >
                                                {copiedKey === key ? (
                                                    <>
                                                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                                                        Copied!
                                                    </>
                                                ) : (
                                                    <>
                                                        <Copy className="h-3.5 w-3.5" />
                                                        Copy Ready Copy
                                                    </>
                                                )}
                                            </button>
                                        </div>
                                        <h4 className="mt-3 text-base font-bold text-[var(--ink)]">{card.title}</h4>
                                        <p className="mt-1 text-xs text-[var(--mid)]">{card.whyItWorks}</p>
                                        <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--white)] p-3.5 text-sm leading-6 text-[var(--ink)]">
                                            {card.readyCopy}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    ) : null}

                    {/* RENDER WHATSAPP OFFER LINK RESULTS */}
                    {!running && currentOutput && activeTab === "offer" ? (
                        <div className="space-y-4 animate-[dock-rise_280ms_cubic-bezier(0.22,1,0.36,1)_both]">
                            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                                        WhatsApp Broadcast Message
                                    </span>
                                    <div className="flex gap-2">
                                        <button
                                            type="button"
                                            onClick={() => copyText("wa-msg", currentOutput.whatsappBroadcast || "")}
                                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white"
                                        >
                                            {copiedKey === "wa-msg" ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                                            {copiedKey === "wa-msg" ? "Copied!" : "Copy Message"}
                                        </button>
                                        {currentOutput.waLink ? (
                                            <a
                                                href={currentOutput.waLink}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                                            >
                                                Test WhatsApp Link
                                                <ExternalLink className="h-3.5 w-3.5" />
                                            </a>
                                        ) : null}
                                    </div>
                                </div>
                                <p className="mt-3 whitespace-pre-line text-sm leading-6 text-[var(--ink)]">
                                    {currentOutput.whatsappBroadcast}
                                </p>
                            </div>

                            {currentOutput.storyText ? (
                                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-bold uppercase tracking-wider text-blue-700">
                                            Instagram / WhatsApp Story Overlay Text
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => copyText("story-txt", currentOutput.storyText)}
                                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-blue-600 px-3.5 py-1.5 text-xs font-bold text-white"
                                        >
                                            {copiedKey === "story-txt" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                                            {copiedKey === "story-txt" ? "Copied!" : "Copy Story Text"}
                                        </button>
                                    </div>
                                    <p className="mt-3 whitespace-pre-line text-sm font-semibold leading-6 text-[var(--ink)]">
                                        {currentOutput.storyText}
                                    </p>
                                </div>
                            ) : null}
                        </div>
                    ) : null}
                </div>
            </div>
        </div>
    );
}
