"use client";

import { useMemo, useState } from "react";
import {
    BookOpen,
    CalendarDays,
    Check,
    CheckCircle2,
    ChefHat,
    Clock3,
    Copy,
    MapPin,
    MessageCircle,
    Phone,
    Scissors,
    Sparkles,
    UtensilsCrossed,
    X,
} from "lucide-react";
import { buildNextSevenDaysIST } from "./client/ScheduleOnCalendarBox";

const ORVA_WHATSAPP_NUMBER = "919281307982";
const ORVA_UPI_ID = "9700838230@axl";

const TIME_SLOTS_IST = [
    "9:00 AM IST",
    "11:00 AM IST",
    "1:00 PM IST",
    "4:00 PM IST",
    "6:00 PM IST",
    "8:00 PM IST",
];

const HOME_SERVICES = [
    {
        id: "ginger-garlic-paste",
        title: "Homemade Ginger Garlic Paste",
        tagline: "100% pure, preservative-free, freshly ground to order",
        badge: "Homemade Kitchen",
        preBookNote: "Pre-book 24 hrs in advance",
        priceLabel: "Starts ₹120",
        gradient: "from-amber-500/15 via-orange-500/10 to-yellow-500/15",
        accentText: "text-amber-700",
        accentBg: "bg-amber-50 border-amber-200",
        iconBg: "bg-gradient-to-br from-amber-500 to-orange-600",
        icon: UtensilsCrossed,
        highlights: [
            "Fresh hand-peeled ginger & garlic — zero chemicals or water",
            "Prepared hygienically in verified women-led home kitchens",
            "Ground fresh only after your pre-booking is confirmed",
        ],
        options: [
            { label: "250g Fresh Jar", price: "₹120" },
            { label: "500g Family Pack", price: "₹220" },
            { label: "1 Kg Value Pack", price: "₹420" },
            { label: "Bulk / Custom Quantity", price: "Confirm on WhatsApp" },
        ],
        modes: ["Home Delivery", "Self Pickup"],
        notesPlaceholder: "E.g., coarse or fine texture, extra garlic ratio, landmark...",
    },
    {
        id: "womens-tailoring",
        title: "Women's Dress Tailoring & Stitching",
        tagline: "Trusted women-only home tailors for comfortable, exact fitting",
        badge: "Women-Only Tailoring",
        preBookNote: "Pre-book stitching slot",
        priceLabel: "Starts ₹150",
        gradient: "from-rose-500/15 via-pink-500/10 to-fuchsia-500/15",
        accentText: "text-rose-700",
        accentBg: "bg-rose-50 border-rose-200",
        iconBg: "bg-gradient-to-br from-rose-500 to-pink-600",
        icon: Scissors,
        highlights: [
            "100% women-only tailoring experience — safe & comfortable",
            "Blouses, salwar suits, kurtis, abayas, festive wear & alterations",
            "Measurements via sample dress or doorstep appointment",
        ],
        options: [
            { label: "Simple Blouse Stitching", price: "From ₹350" },
            { label: "Lining / Designer Blouse", price: "From ₹650" },
            { label: "Salwar Suit / Kurti Set", price: "From ₹600" },
            { label: "Alterations & Fitting", price: "From ₹150" },
            { label: "Festive / Bridal Custom Outfit", price: "Confirm on WhatsApp" },
        ],
        modes: ["Doorstep Measurement / Pickup", "Drop Fabric at Tailor"],
        notesPlaceholder: "E.g., cotton lining blouse, neck design preference, sample dress ready...",
    },
    {
        id: "tuition-services",
        title: "Home & Online Tuition",
        tagline: "Caring, qualified women tutors for steady academic growth",
        badge: "Women Tutors",
        preBookNote: "Pre-book batch / demo",
        priceLabel: "Flexible Monthly Plans",
        gradient: "from-blue-500/15 via-indigo-500/10 to-sky-500/15",
        accentText: "text-blue-700",
        accentBg: "bg-blue-50 border-blue-200",
        iconBg: "bg-gradient-to-br from-blue-600 to-indigo-600",
        icon: BookOpen,
        highlights: [
            "Dedicated women tutors for Grades 1–10 (all school boards)",
            "Daily homework support, Maths, Science, English & Spoken English",
            "Available for both 1-on-1 home visits and live online classes",
        ],
        options: [
            { label: "Primary (Grades 1–5)", price: "Monthly Plan" },
            { label: "Middle School (Grades 6–8)", price: "Monthly Plan" },
            { label: "High School (Grades 9–10)", price: "Monthly Plan" },
            { label: "Spoken English / Homework Help", price: "Flexible Plan" },
            { label: "Book a Trial / Demo Class", price: "Pre-Book Slot" },
        ],
        modes: ["Home Tuition", "Online Tuition"],
        notesPlaceholder: "E.g., student's class/grade, school board (CBSE/ICSE/State), subjects needed...",
    },
    {
        id: "cloud-kitchen",
        title: "Homemade Cloud Kitchen & Tiffins",
        tagline: "Fresh, hygienic home-cooked meals & party trays made on order",
        badge: "Cloud Kitchen",
        preBookNote: "Pre-book 6–24 hrs ahead",
        priceLabel: "Made to Order",
        gradient: "from-emerald-500/15 via-teal-500/10 to-green-500/15",
        accentText: "text-emerald-700",
        accentBg: "bg-emerald-50 border-emerald-200",
        iconBg: "bg-gradient-to-br from-emerald-500 to-teal-600",
        icon: ChefHat,
        highlights: [
            "Cooked fresh in spotless women-run home kitchens — zero stale stock",
            "Daily tiffins, weekly lunch/dinner plans, family combos & snacks",
            "Custom spice level, oil preference & family/party pre-order trays",
        ],
        options: [
            { label: "Single Home Meal / Tiffin Box", price: "Pre-Book" },
            { label: "Weekly Tiffin Plan (Mon–Sat)", price: "Pre-Book" },
            { label: "Family Meal Pack (4–6 People)", price: "Pre-Book" },
            { label: "Snacks / Party Pre-Order Tray", price: "Pre-Book" },
            { label: "Custom Dish / Special Menu", price: "Confirm on WhatsApp" },
        ],
        modes: ["Home Delivery", "Self Pickup"],
        notesPlaceholder: "E.g., Veg or Non-Veg, spice level, number of people, dishes preferred...",
    },
];

export function HomeServicesMarketplace() {
    const weekDays = useMemo(() => buildNextSevenDaysIST(), []);
    const [activeService, setActiveService] = useState(null);
    const [selectedOption, setSelectedOption] = useState("");
    const [quantity, setQuantity] = useState(1);
    const [mode, setMode] = useState("");
    const [preferredDay, setPreferredDay] = useState(weekDays[1]?.iso || weekDays[0].iso);
    const [preferredTime, setPreferredTime] = useState("11:00 AM IST");
    const [customerName, setCustomerName] = useState("");
    const [customerPhone, setCustomerPhone] = useState("");
    const [customerArea, setCustomerArea] = useState("");
    const [notes, setNotes] = useState("");
    const [paymentChoice, setPaymentChoice] = useState("confirm_first"); // "upi_advance" | "confirm_first"
    const [copiedUpi, setCopiedUpi] = useState(false);
    const [copiedSummary, setCopiedSummary] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const [formError, setFormError] = useState("");

    const openBooking = (service, initialOption = "") => {
        setActiveService(service);
        setSelectedOption(initialOption || `${service.options[0].label} (${service.options[0].price})`);
        setQuantity(1);
        setMode(service.modes[0]);
        setPreferredDay(weekDays[1]?.iso || weekDays[0].iso);
        setPreferredTime("11:00 AM IST");
        setNotes("");
        setPaymentChoice("confirm_first");
        setSubmitted(false);
        setFormError("");
    };

    const closeBooking = () => {
        setActiveService(null);
        setSubmitted(false);
        setFormError("");
    };

    const copyUpi = async () => {
        try {
            await navigator.clipboard?.writeText(ORVA_UPI_ID);
            setCopiedUpi(true);
            setTimeout(() => setCopiedUpi(false), 2200);
        } catch {
            // Clipboard may be unavailable in restricted contexts
        }
    };

    const buildWhatsAppMessage = () => {
        if (!activeService) return "";
        const dayObj = weekDays.find((d) => d.iso === preferredDay);
        const dayText = dayObj ? `${dayObj.label} (${dayObj.dayNum} ${dayObj.monthShort})` : preferredDay;
        const payText = paymentChoice === "upi_advance"
            ? `Paying via UPI (${ORVA_UPI_ID}) — will share screenshot`
            : "Confirm order & total on WhatsApp first";

        return [
            `Hello ORVA! I would like to *PRE-BOOK* a Womenpreneurs Home Service:`,
            ``,
            `*Service:* ${activeService.title}`,
            `*Option:* ${selectedOption}`,
            `*Quantity:* ${quantity}`,
            `*Preferred Date:* ${dayText}`,
            `*Preferred Time:* ${preferredTime}`,
            `*Fulfilment Mode:* ${mode}`,
            `*Payment:* ${payText}`,
            ``,
            `*Customer Name:* ${customerName.trim()}`,
            `*Phone / WhatsApp:* ${customerPhone.trim()}`,
            `*Area / Address:* ${customerArea.trim()}`,
            notes.trim() ? `*Notes:* ${notes.trim()}` : "",
            ``,
            `Sent via ORVA Home Services (orva.digital/services)`,
        ].filter(Boolean).join("\n");
    };

    const handleConfirmWhatsApp = (e) => {
        e.preventDefault();
        setFormError("");
        if (!customerName.trim()) {
            setFormError("Please enter your name so we can confirm your booking.");
            return;
        }
        if (!customerPhone.trim() || customerPhone.replace(/\D/g, "").length < 10) {
            setFormError("Please enter a valid 10-digit phone / WhatsApp number.");
            return;
        }
        if (!customerArea.trim()) {
            setFormError("Please enter your area / locality (e.g., Tolichowki, Hyderabad).");
            return;
        }

        const msg = buildWhatsAppMessage();
        const url = `https://wa.me/${ORVA_WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`;
        window.open(url, "_blank", "noopener,noreferrer");
        setSubmitted(true);
    };

    const copyBookingText = async () => {
        try {
            await navigator.clipboard?.writeText(buildWhatsAppMessage());
            setCopiedSummary(true);
            setTimeout(() => setCopiedSummary(false), 2200);
        } catch {
            // ignore
        }
    };

    const enrollWhatsAppUrl = `https://wa.me/${ORVA_WHATSAPP_NUMBER}?text=${encodeURIComponent(
        "Hello ORVA! I would like to enroll a woman service provider in ORVA Womenpreneurs / Home Services.\n\n• Name:\n• Skill / Service (Tailoring / Ginger Garlic Paste / Tuition / Cloud Kitchen / Other):\n• Area / Locality:\n• Contact Phone Number:"
    )}`;

    return (
        <section id="home-services" className="border-b border-[var(--border)] bg-[linear-gradient(180deg,#f5f8ff_0%,#ffffff_100%)]">
            <div className="mx-auto max-w-6xl px-5 py-14 sm:px-6 md:px-10 md:py-18">
                {/* Section Header */}
                <div>
                    <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[var(--accent)]">
                        ORVA Home Services · Womenpreneurs
                    </p>
                    <h2 className="mt-2 max-w-3xl text-3xl font-black tracking-tight text-[var(--ink)] sm:text-4xl">
                        Trusted Women-Led Home Services — Fresh, Personal &amp; Made to Order.
                    </h2>
                    <p className="mt-2.5 max-w-2xl text-sm leading-6 text-[var(--mid)] sm:text-base">
                        Every service is crafted by skilled, verified local women entrepreneurs. All items &amp; slots are{" "}
                        <strong className="text-[var(--ink)]">order-based with advance pre-booking</strong> — no account needed. Pre-book in 30 seconds and confirm directly on WhatsApp!
                    </p>
                </div>

                {/* 4 Order-Based Pre-Booking Service Cards */}
                <div className="mt-9 grid gap-6 md:grid-cols-2">
                    {HOME_SERVICES.map((service) => {
                        const Icon = service.icon;
                        return (
                            <article
                                key={service.id}
                                className="interactive-tile flex flex-col justify-between overflow-hidden rounded-3xl border border-[var(--border)] bg-white shadow-[0_18px_50px_rgba(15,25,35,0.07)]"
                            >
                                <div>
                                    {/* Top Visual Header */}
                                    <div className={`bg-gradient-to-br ${service.gradient} border-b border-[var(--border)] p-5 sm:p-6`}>
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="flex items-center gap-3.5">
                                                <div className={`flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl ${service.iconBg} text-white shadow-lg`}>
                                                    <Icon className="h-6 w-6" />
                                                </div>
                                                <div>
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${service.accentBg} ${service.accentText}`}>
                                                            {service.badge}
                                                        </span>
                                                        <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-bold text-[var(--ink)] shadow-xs">
                                                            <Clock3 className="h-3 w-3 text-[var(--accent)]" />
                                                            {service.preBookNote}
                                                        </span>
                                                    </div>
                                                    <h3 className="mt-1.5 text-xl font-extrabold tracking-tight text-[var(--ink)]">
                                                        {service.title}
                                                    </h3>
                                                </div>
                                            </div>
                                            <span className="shrink-0 rounded-full bg-[var(--ink)] px-3 py-1 text-xs font-extrabold text-white">
                                                {service.priceLabel}
                                            </span>
                                        </div>
                                        <p className="mt-3 text-sm font-medium text-[var(--ink3)]">{service.tagline}</p>
                                    </div>

                                    {/* Highlights & Quick Option Pills */}
                                    <div className="p-5 sm:p-6">
                                        <ul className="space-y-2 text-sm text-[var(--mid)]">
                                            {service.highlights.map((point) => (
                                                <li key={point} className="flex items-start gap-2">
                                                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                                                    <span>{point}</span>
                                                </li>
                                            ))}
                                        </ul>

                                        <div className="mt-4">
                                            <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-[var(--muted)]">
                                                Available Pre-Book Options (Tap to Select)
                                            </p>
                                            <div className="mt-2 flex flex-wrap gap-1.5">
                                                {service.options.map((opt) => (
                                                    <button
                                                        key={opt.label}
                                                        type="button"
                                                        onClick={() => openBooking(service, `${opt.label} (${opt.price})`)}
                                                        className="cursor-pointer rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold text-[var(--ink)] transition hover:border-[var(--accent)] hover:bg-[var(--accent-light)] hover:text-[var(--accent)]"
                                                    >
                                                        {opt.label} · <span className="text-[var(--accent)]">{opt.price}</span>
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Card Footer CTA */}
                                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] bg-[var(--surface)]/65 px-5 py-4 sm:px-6">
                                    <span className="text-xs font-bold text-[var(--mid)]">
                                        ✓ Order-based · Verified by ORVA
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => openBooking(service)}
                                        className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[linear-gradient(135deg,#16a34a_0%,#10b981_65%,#059669_100%)] px-5 py-2.5 text-sm font-extrabold text-white shadow-[0_12px_28px_-6px_rgba(16,185,129,0.5)] transition hover:-translate-y-0.5 hover:shadow-[0_16px_34px_-6px_rgba(16,185,129,0.62)] active:scale-95"
                                    >
                                        <MessageCircle className="h-4 w-4" />
                                        Pre-Book on WhatsApp
                                    </button>
                                </div>
                            </article>
                        );
                    })}
                </div>

                {/* Womenpreneurs Enrollment Banner (Zero-Tech Friendly!) */}
                <div className="mt-10 overflow-hidden rounded-3xl border border-blue-200 bg-[linear-gradient(135deg,#0f1923_0%,#172c4a_55%,#1b4fd8_100%)] p-6 text-white shadow-xl sm:p-8">
                    <div className="grid items-center gap-6 lg:grid-cols-[1.35fr_0.85fr]">
                        <div>
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-sky-200">
                                <Sparkles className="h-3.5 w-3.5" />
                                For Womenpreneurs · Zero Tech Needed
                            </span>
                            <h3 className="mt-3 text-2xl font-black tracking-tight sm:text-3xl">
                                Good at cooking, tailoring, homemade pastes, or teaching? Earn from home with ORVA.
                            </h3>
                            <p className="mt-2.5 max-w-2xl text-sm leading-6 text-white/80">
                                No smartphone or app knowledge required! Our team lists your skill on ORVA, sends you confirmed pre-booked orders by{" "}
                                <strong className="text-white">phone call / SMS / WhatsApp</strong>, and transfers your earnings directly.
                            </p>
                            <div className="mt-4 flex flex-wrap gap-3 text-xs font-bold text-sky-100">
                                <span className="rounded-full bg-white/10 px-3 py-1">1. Contact ORVA Admin</span>
                                <span className="rounded-full bg-white/10 px-3 py-1">2. We List Your Service</span>
                                <span className="rounded-full bg-white/10 px-3 py-1">3. Get Pre-Booked Orders &amp; Earn</span>
                            </div>
                        </div>

                        <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
                            <a
                                href={enrollWhatsAppUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-center gap-2 rounded-full bg-emerald-500 px-6 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-emerald-900/30 transition hover:-translate-y-0.5 hover:bg-emerald-400"
                            >
                                <MessageCircle className="h-4 w-4" />
                                Enroll as a Womenpreneur (WhatsApp)
                            </a>
                            <a
                                href={`tel:+${ORVA_WHATSAPP_NUMBER}`}
                                className="inline-flex items-center justify-center gap-2 rounded-full border border-white/25 bg-white/10 px-6 py-3 text-sm font-bold text-white backdrop-blur-sm transition hover:bg-white/20"
                            >
                                <Phone className="h-4 w-4" />
                                Call ORVA Support (+91 92813 07982)
                            </a>
                        </div>
                    </div>
                </div>
            </div>

            {/* Interactive Pre-Booking Modal (Directs to WhatsApp) */}
            {activeService ? (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label={`Pre-book ${activeService.title}`}
                    className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
                    onClick={closeBooking}
                >
                    <div
                        className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-[var(--border)] bg-white p-5 shadow-2xl sm:rounded-3xl sm:p-6"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] pb-4">
                            <div>
                                <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${activeService.accentBg} ${activeService.accentText}`}>
                                    Pre-Booking · {activeService.preBookNote}
                                </span>
                                <h3 className="mt-1.5 text-xl font-extrabold text-[var(--ink)]">{activeService.title}</h3>
                                <p className="text-xs text-[var(--mid)]">
                                    Fill in your booking details — tapping confirm opens WhatsApp directly with ORVA.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={closeBooking}
                                aria-label="Close booking form"
                                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--mid)] hover:text-[var(--ink)]"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <form onSubmit={handleConfirmWhatsApp} className="mt-4 space-y-4">
                            {/* Step 1: Select Option */}
                            <div>
                                <label className="field-label">1. Select Package / Option</label>
                                <div className="grid gap-2 sm:grid-cols-2">
                                    {activeService.options.map((opt) => {
                                        const val = `${opt.label} (${opt.price})`;
                                        const active = selectedOption === val;
                                        return (
                                            <button
                                                key={opt.label}
                                                type="button"
                                                onClick={() => setSelectedOption(val)}
                                                className={`cursor-pointer rounded-xl border-2 px-3 py-2.5 text-left transition ${
                                                    active
                                                        ? "border-[var(--accent)] bg-[var(--accent-light)]"
                                                        : "border-[var(--border)] bg-white hover:border-blue-300"
                                                }`}
                                            >
                                                <span className="block text-xs font-extrabold text-[var(--ink)]">{opt.label}</span>
                                                <span className="block text-[11px] font-bold text-[var(--accent)]">{opt.price}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Step 2: Quantity & Fulfilment Mode */}
                            <div className="grid gap-3 sm:grid-cols-2">
                                <div>
                                    <label className="field-label">Quantity / Count</label>
                                    <div className="inline-flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5">
                                        <button
                                            type="button"
                                            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg bg-white text-base font-black text-[var(--ink)] shadow-xs"
                                        >
                                            −
                                        </button>
                                        <span className="min-w-6 text-center text-sm font-extrabold text-[var(--ink)]">{quantity}</span>
                                        <button
                                            type="button"
                                            onClick={() => setQuantity((q) => Math.min(25, q + 1))}
                                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg bg-white text-base font-black text-[var(--ink)] shadow-xs"
                                        >
                                            +
                                        </button>
                                    </div>
                                </div>

                                <div>
                                    <label className="field-label">Delivery / Service Mode</label>
                                    <div className="flex flex-wrap gap-1.5">
                                        {activeService.modes.map((m) => (
                                            <button
                                                key={m}
                                                type="button"
                                                onClick={() => setMode(m)}
                                                className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                                                    mode === m
                                                        ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                                                        : "border-[var(--border)] bg-white text-[var(--mid)]"
                                                }`}
                                            >
                                                {m}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            {/* Step 3: Preferred Date & 12-Hour IST Time */}
                            <div className="grid gap-3 sm:grid-cols-2">
                                <div>
                                    <label className="field-label">
                                        <CalendarDays className="mr-1 inline h-3.5 w-3.5 text-[var(--accent)]" />
                                        Preferred Date (IST)
                                    </label>
                                    <select
                                        value={preferredDay}
                                        onChange={(e) => setPreferredDay(e.target.value)}
                                        className="form-field text-sm font-bold"
                                    >
                                        {weekDays.map((d) => (
                                            <option key={d.iso} value={d.iso}>
                                                {d.label} ({d.dayNum} {d.monthShort})
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="field-label">
                                        <Clock3 className="mr-1 inline h-3.5 w-3.5 text-[var(--accent)]" />
                                        Preferred Time (12-Hr IST)
                                    </label>
                                    <select
                                        value={preferredTime}
                                        onChange={(e) => setPreferredTime(e.target.value)}
                                        className="form-field text-sm font-bold"
                                    >
                                        {TIME_SLOTS_IST.map((slot) => (
                                            <option key={slot} value={slot}>{slot}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {/* Step 4: Customer Details */}
                            <div className="grid gap-3 sm:grid-cols-2">
                                <div>
                                    <label className="field-label">Your Name *</label>
                                    <input
                                        type="text"
                                        className="form-field text-sm"
                                        placeholder="Enter your full name"
                                        value={customerName}
                                        onChange={(e) => setCustomerName(e.target.value)}
                                    />
                                </div>
                                <div>
                                    <label className="field-label">Phone / WhatsApp Number *</label>
                                    <input
                                        type="tel"
                                        className="form-field text-sm"
                                        placeholder="10-digit mobile number"
                                        value={customerPhone}
                                        onChange={(e) => setCustomerPhone(e.target.value)}
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="field-label">
                                    <MapPin className="mr-1 inline h-3.5 w-3.5 text-[var(--accent)]" />
                                    Area / Delivery Address *
                                </label>
                                <input
                                    type="text"
                                    className="form-field text-sm"
                                    placeholder="E.g., Tolichowki, Mehdipatnam, Banjara Hills, Hyderabad"
                                    value={customerArea}
                                    onChange={(e) => setCustomerArea(e.target.value)}
                                />
                            </div>

                            <div>
                                <label className="field-label">Notes / Preferences (Optional)</label>
                                <textarea
                                    rows={2}
                                    className="form-field text-sm"
                                    placeholder={activeService.notesPlaceholder}
                                    value={notes}
                                    onChange={(e) => setNotes(e.target.value)}
                                />
                            </div>

                            {/* Payment Preference (UPI ID 9700838230@axl or Confirm on WhatsApp) */}
                            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3.5">
                                <p className="text-xs font-extrabold text-emerald-900">Pre-Booking Payment Preference</p>
                                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                                    <button
                                        type="button"
                                        onClick={() => setPaymentChoice("confirm_first")}
                                        className={`cursor-pointer rounded-xl border-2 p-2.5 text-left text-xs font-bold transition ${
                                            paymentChoice === "confirm_first"
                                                ? "border-emerald-600 bg-white text-emerald-900 shadow-xs"
                                                : "border-emerald-200/70 bg-white/60 text-emerald-800"
                                        }`}
                                    >
                                        Confirm on WhatsApp First
                                        <span className="mt-0.5 block text-[11px] font-medium text-[var(--mid)]">
                                            Verify timing &amp; total before paying
                                        </span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setPaymentChoice("upi_advance")}
                                        className={`cursor-pointer rounded-xl border-2 p-2.5 text-left text-xs font-bold transition ${
                                            paymentChoice === "upi_advance"
                                                ? "border-emerald-600 bg-white text-emerald-900 shadow-xs"
                                                : "border-emerald-200/70 bg-white/60 text-emerald-800"
                                        }`}
                                    >
                                        Pay via UPI ({ORVA_UPI_ID})
                                        <span className="mt-0.5 block text-[11px] font-medium text-[var(--mid)]">
                                            Share UPI screenshot in WhatsApp chat
                                        </span>
                                    </button>
                                </div>
                                {paymentChoice === "upi_advance" ? (
                                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-xs ring-1 ring-emerald-200">
                                        <span className="font-bold text-[var(--ink)]">
                                            ORVA UPI ID: <code className="text-emerald-700">{ORVA_UPI_ID}</code>
                                        </span>
                                        <button
                                            type="button"
                                            onClick={copyUpi}
                                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white"
                                        >
                                            {copiedUpi ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                                            {copiedUpi ? "Copied!" : "Copy UPI"}
                                        </button>
                                    </div>
                                ) : null}
                            </div>

                            {formError ? (
                                <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-bold text-red-700">
                                    {formError}
                                </p>
                            ) : null}

                            {submitted ? (
                                <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs text-emerald-900">
                                    <p className="flex items-center gap-1.5 font-extrabold">
                                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                        WhatsApp opened with your pre-booking!
                                    </p>
                                    <p className="mt-1">
                                        Just tap <strong>Send</strong> inside WhatsApp to confirm with ORVA. Didn&apos;t open?
                                    </p>
                                    <button
                                        type="button"
                                        onClick={copyBookingText}
                                        className="mt-2 inline-flex cursor-pointer items-center gap-1 rounded-full bg-white px-3 py-1 font-bold text-emerald-800 ring-1 ring-emerald-300"
                                    >
                                        {copiedSummary ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                                        {copiedSummary ? "Copied booking text!" : "Copy Booking Message"}
                                    </button>
                                </div>
                            ) : null}

                            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                                <button
                                    type="button"
                                    onClick={closeBooking}
                                    className="btn-secondary rounded-full px-5"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[linear-gradient(135deg,#16a34a_0%,#10b981_65%,#059669_100%)] px-6 py-3 text-sm font-extrabold text-white shadow-lg shadow-emerald-600/30 transition hover:-translate-y-0.5"
                                >
                                    <MessageCircle className="h-4 w-4" />
                                    Confirm &amp; Pre-Book on WhatsApp
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            ) : null}
        </section>
    );
}
