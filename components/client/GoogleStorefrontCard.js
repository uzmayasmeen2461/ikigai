"use client";

import { useEffect, useRef, useState } from "react";
import {
    AlertCircle,
    Check,
    CheckCircle2,
    Copy,
    ExternalLink,
    Globe,
    Loader2,
    MapPin,
    Save,
    Search,
    Sparkles,
} from "lucide-react";
import { supabase } from "../../app/lib/supabase";

async function authedFetch(url, options = {}) {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    const headers = { ...(options.headers || {}) };
    if (token) headers.Authorization = `Bearer ${token}`;
    return fetch(url, { ...options, headers });
}

function clientSlugify(input = "") {
    return String(input || "")
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 64);
}

export function GoogleStorefrontCard() {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [copied, setCopied] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [productCount, setProductCount] = useState(0);
    const [slugTouched, setSlugTouched] = useState(false);
    const [slugStatus, setSlugStatus] = useState({
        checking: false,
        available: true,
        reason: "",
        suggestions: [],
    });
    const checkTimerRef = useRef(null);

    const [form, setForm] = useState({
        shopName: "",
        contactName: "",
        category: "",
        city: "",
        area: "",
        address: "",
        phone: "",
        whatsapp: "",
        tagline: "",
        googleMapsUrl: "",
        slug: "",
        url: "",
        enabled: true,
    });

    useEffect(() => {
        let active = true;
        async function load() {
            try {
                const res = await authedFetch("/api/client/google-storefront");
                const data = await res.json();
                if (!active) return;
                if (res.ok && data?.storefront) {
                    const sf = data.storefront;
                    setForm({
                        shopName: sf.shopName === "ORVA Partner Store" ? "" : sf.shopName || "",
                        contactName: sf.contactName || "",
                        category: sf.category || "",
                        city: sf.city || "",
                        area: sf.area || "",
                        address: sf.address || "",
                        phone: sf.phone || "",
                        whatsapp: sf.whatsapp || "",
                        tagline: sf.tagline || "",
                        googleMapsUrl: sf.googleMapsUrl || "",
                        slug: sf.slug || "",
                        url: sf.url || "",
                        enabled: sf.enabled !== false,
                    });
                    if (sf.hasCustomSlug) setSlugTouched(true);
                    setProductCount(Number(data.productCount || 0));
                }
            } catch {
                // ignore load error
            } finally {
                if (active) setLoading(false);
            }
        }
        load();
        return () => {
            active = false;
        };
    }, []);

    // Live debounced availability check whenever slug changes
    useEffect(() => {
        if (loading) return;
        const cleanSlug = clientSlugify(form.slug);
        if (!cleanSlug) {
            setSlugStatus({
                checking: false,
                available: false,
                reason: "Enter a custom shop link (at least 3 characters).",
                suggestions: [],
            });
            return;
        }

        if (checkTimerRef.current) clearTimeout(checkTimerRef.current);
        setSlugStatus((prev) => ({ ...prev, checking: true }));

        checkTimerRef.current = setTimeout(async () => {
            try {
                const qs = new URLSearchParams({
                    checkSlug: cleanSlug,
                    city: form.city || "",
                });
                const res = await authedFetch(`/api/client/google-storefront?${qs.toString()}`);
                const data = await res.json();
                if (res.ok) {
                    setSlugStatus({
                        checking: false,
                        available: Boolean(data.available),
                        reason: data.reason || "",
                        suggestions: Array.isArray(data.suggestions) ? data.suggestions : [],
                    });
                } else {
                    setSlugStatus({ checking: false, available: true, reason: "", suggestions: [] });
                }
            } catch {
                setSlugStatus({ checking: false, available: true, reason: "", suggestions: [] });
            }
        }, 350);

        return () => {
            if (checkTimerRef.current) clearTimeout(checkTimerRef.current);
        };
    }, [form.slug, form.city, loading]);

    function handleShopNameChange(val) {
        setForm((prev) => {
            const next = { ...prev, shopName: val };
            if (!slugTouched) {
                const auto = clientSlugify(val);
                if (auto) next.slug = auto;
            }
            return next;
        });
    }

    function handleSlugChange(val) {
        setSlugTouched(true);
        const sanitized = String(val || "")
            .toLowerCase()
            .replace(/[^a-z0-9-]/g, "-")
            .replace(/-{2,}/g, "-")
            .slice(0, 64);
        setForm((prev) => ({ ...prev, slug: sanitized }));
    }

    function applySuggestion(suggestedSlug) {
        setSlugTouched(true);
        setForm((prev) => ({ ...prev, slug: suggestedSlug }));
    }

    async function handleSave(e) {
        e.preventDefault();
        if (!slugStatus.available) {
            setError(slugStatus.reason || "Please choose an available shop link first.");
            return;
        }
        setSaving(true);
        setMessage("");
        setError("");
        try {
            const res = await authedFetch("/api/client/google-storefront", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    ...form,
                    slug: clientSlugify(form.slug),
                }),
            });
            const data = await res.json();
            if (!res.ok) {
                setError(data?.error || "Could not save Google Storefront settings.");
                if (Array.isArray(data?.suggestions) && data.suggestions.length) {
                    setSlugStatus({
                        checking: false,
                        available: false,
                        reason: data.error || "Link already taken.",
                        suggestions: data.suggestions,
                    });
                }
            } else if (data?.storefront) {
                setSlugTouched(true);
                setForm((prev) => ({
                    ...prev,
                    slug: data.storefront.slug,
                    url: data.storefront.url,
                }));
                setMessage(
                    `Published! Your custom Google storefront (${data.storefront.url}) is now live and automatically synced with ORVA's Google Sitemap (₹0 cost).`
                );
            }
        } catch (err) {
            setError(err?.message || "Network error while saving.");
        } finally {
            setSaving(false);
        }
    }

    const previewSlug = clientSlugify(form.slug) || "your-shop-name";
    const previewUrl = `https://www.orva.digital/shop/${previewSlug}`;
    const previewName = form.shopName.trim() || "Your Shop Name";
    const previewCategory = form.category.trim() || "Local Retail & Services";
    const previewLocation = [form.area.trim(), form.city.trim()].filter(Boolean).join(", ");
    const previewTitle = `${previewName}${previewLocation ? ` — ${previewCategory} in ${previewLocation}` : ` — ${previewCategory}`} | ORVA`;
    const previewDescription = (
        form.tagline.trim() ||
        `Explore verified products, offers & direct WhatsApp ordering from ${previewName}.`
    ).slice(0, 155);
    const googleCheckQuery = encodeURIComponent(
        `"${previewName}"${form.city.trim() ? ` ${form.city.trim()}` : ""}`
    );

    function copyUrl() {
        const target = form.url || previewUrl;
        navigator.clipboard?.writeText(target);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    }

    return (
        <section className="dashboard-panel mt-6 p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <span className="dashboard-badge badge-green">100% Free Organic Google SEO</span>
                    <h2 className="mt-3 text-xl font-black text-[var(--ink)]">
                        Google-Indexed Storefront &amp; Custom Shop Link
                    </h2>
                    <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--mid)]">
                        Choose your own clean Google URL, preview how your shop looks on Google Search, edit all business &amp; contact details, and publish automatically to Google ({productCount} catalog items synced · ₹0 cost).
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={copyUrl} className="btn-secondary">
                        {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                        {copied ? "Copied Link" : "Copy Shop Link"}
                    </button>
                    {form.url ? (
                        <a href={form.url} target="_blank" rel="noopener noreferrer" className="btn-primary">
                            <Globe className="h-4 w-4" />
                            View Live Shop
                            <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                    ) : null}
                </div>
            </div>

            {/* Live Google Search Result Preview */}
            <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600">
                        <Sparkles className="h-4 w-4 text-blue-600" />
                        Live Google Search Preview
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <a
                            href={`https://www.google.com/search?q=${googleCheckQuery}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-200"
                        >
                            <Search className="h-3.5 w-3.5" />
                            Check Name on Google
                            <ExternalLink className="h-3 w-3" />
                        </a>
                        <a
                            href="https://business.google.com/create"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 ring-1 ring-emerald-200 transition hover:bg-emerald-100"
                        >
                            <MapPin className="h-3.5 w-3.5" />
                            Add on Google Maps (Free)
                        </a>
                    </div>
                </div>

                <div className="mt-4 max-w-2xl">
                    <div className="flex items-center gap-2.5">
                        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-600 text-xs font-black text-white">
                            α
                        </div>
                        <div className="min-w-0 leading-tight">
                            <p className="text-xs font-semibold text-slate-800">ORVA</p>
                            <p className="truncate text-xs text-slate-500">
                                https://www.orva.digital › shop › <span className="font-semibold text-slate-700">{previewSlug}</span>
                            </p>
                        </div>
                    </div>
                    <p className="mt-2 text-lg font-medium leading-snug text-[#1a0dab] sm:text-xl">
                        {previewTitle}
                    </p>
                    <p className="mt-1 text-sm leading-6 text-[#4d5156]">
                        {previewDescription}
                        {form.address.trim() ? ` · 📍 ${form.address.trim()}` : ""}
                        {form.phone.trim() || form.whatsapp.trim()
                            ? ` · 📞 ${form.phone.trim() || form.whatsapp.trim()}`
                            : ""}
                    </p>
                </div>
            </div>

            {loading ? (
                <div className="mt-6 flex items-center gap-2 text-sm text-[var(--mid)]">
                    <Loader2 className="h-4 w-4 animate-spin" /> Loading storefront settings...
                </div>
            ) : (
                <form onSubmit={handleSave} className="mt-6 grid gap-4 md:grid-cols-2">
                    <div>
                        <label className="text-xs font-bold uppercase tracking-wider text-[var(--mid)]">
                            Shop / Business Name *
                        </label>
                        <input
                            className="input-field mt-1.5 w-full"
                            placeholder="e.g. Royal Garments & Boutique"
                            value={form.shopName}
                            onChange={(e) => handleShopNameChange(e.target.value)}
                            required
                        />
                    </div>

                    <div>
                        <label className="text-xs font-bold uppercase tracking-wider text-[var(--mid)]">
                            Custom Google Shop Link *
                        </label>
                        <div className="mt-1.5 flex items-center overflow-hidden rounded-xl border border-[var(--border)] bg-white focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/20">
                            <span className="shrink-0 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-500 border-r border-slate-200">
                                orva.digital/shop/
                            </span>
                            <input
                                className="w-full px-3 py-2.5 text-sm font-semibold text-slate-900 outline-none"
                                placeholder="royal-garments-hyderabad"
                                value={form.slug}
                                onChange={(e) => handleSlugChange(e.target.value)}
                                required
                            />
                        </div>

                        {/* Live Availability Feedback */}
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                            {slugStatus.checking ? (
                                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-500">
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking link availability...
                                </span>
                            ) : slugStatus.available ? (
                                <span className="inline-flex items-center gap-1.5 font-bold text-emerald-700">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    {slugStatus.reason || "Available on www.orva.digital!"}
                                </span>
                            ) : (
                                <div className="w-full space-y-2">
                                    <span className="inline-flex items-center gap-1.5 font-bold text-rose-600">
                                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                                        {slugStatus.reason}
                                    </span>
                                    {slugStatus.suggestions?.length ? (
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="font-semibold text-slate-500">Try available:</span>
                                            {slugStatus.suggestions.map((sug) => (
                                                <button
                                                    key={sug}
                                                    type="button"
                                                    onClick={() => applySuggestion(sug)}
                                                    className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 ring-1 ring-blue-200 transition hover:bg-blue-100"
                                                >
                                                    {sug}
                                                </button>
                                            ))}
                                        </div>
                                    ) : null}
                                </div>
                            )}
                        </div>
                    </div>

                    <div>
                        <label className="text-xs font-bold uppercase tracking-wider text-[var(--mid)]">
                            Business Category (Google Keyword)
                        </label>
                        <input
                            className="input-field mt-1.5 w-full"
                            placeholder="e.g. Garment Shop, Hardware Showroom, Umrah Travels"
                            value={form.category}
                            onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                        />
                    </div>

                    <div>
                        <label className="text-xs font-bold uppercase tracking-wider text-[var(--mid)]">
                            Owner / Order Contact Name
                        </label>
                        <input
                            className="input-field mt-1.5 w-full"
                            placeholder="e.g. Mohammed Aamir / Sales Desk"
                            value={form.contactName}
                            onChange={(e) => setForm((p) => ({ ...p, contactName: e.target.value }))}
                        />
                    </div>

                    <div>
                        <label className="text-xs font-bold uppercase tracking-wider text-[var(--mid)]">
                            Mobile / Call Number
                        </label>
                        <input
                            className="input-field mt-1.5 w-full"
                            placeholder="e.g. +91 98765 43210"
                            value={form.phone}
                            onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                        />
                    </div>

                    <div>
                        <label className="text-xs font-bold uppercase tracking-wider text-[var(--mid)]">
                            WhatsApp Order Number
                        </label>
                        <input
                            className="input-field mt-1.5 w-full"
                            placeholder="e.g. +91 98765 43210"
                            value={form.whatsapp}
                            onChange={(e) => setForm((p) => ({ ...p, whatsapp: e.target.value }))}
                        />
                    </div>

                    <div>
                        <label className="text-xs font-bold uppercase tracking-wider text-[var(--mid)]">City</label>
                        <input
                            className="input-field mt-1.5 w-full"
                            placeholder="e.g. Hyderabad, Mumbai, Delhi, Bangalore"
                            value={form.city}
                            onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
                        />
                    </div>

                    <div>
                        <label className="text-xs font-bold uppercase tracking-wider text-[var(--mid)]">
                            Area / Locality
                        </label>
                        <input
                            className="input-field mt-1.5 w-full"
                            placeholder="e.g. Banjara Hills, Abids, Tolichowki"
                            value={form.area}
                            onChange={(e) => setForm((p) => ({ ...p, area: e.target.value }))}
                        />
                    </div>

                    <div className="md:col-span-2">
                        <label className="text-xs font-bold uppercase tracking-wider text-[var(--mid)]">
                            Full Shop Address
                        </label>
                        <input
                            className="input-field mt-1.5 w-full"
                            placeholder="Shop No., Main Road, Landmark, City, Pincode"
                            value={form.address}
                            onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                        />
                    </div>

                    <div className="md:col-span-2">
                        <label className="text-xs font-bold uppercase tracking-wider text-[var(--mid)]">
                            Google Maps Link (Optional)
                        </label>
                        <input
                            className="input-field mt-1.5 w-full"
                            placeholder="https://maps.google.com/..."
                            value={form.googleMapsUrl}
                            onChange={(e) => setForm((p) => ({ ...p, googleMapsUrl: e.target.value }))}
                        />
                    </div>

                    <div className="md:col-span-2">
                        <label className="text-xs font-bold uppercase tracking-wider text-[var(--mid)]">
                            Short Google Description / Tagline
                        </label>
                        <input
                            className="input-field mt-1.5 w-full"
                            placeholder="Best ethnic wear, kurtis & men's garments with latest collection and home delivery."
                            value={form.tagline}
                            onChange={(e) => setForm((p) => ({ ...p, tagline: e.target.value }))}
                        />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 md:col-span-2">
                        <label className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
                            <input
                                type="checkbox"
                                checked={form.enabled}
                                onChange={(e) => setForm((p) => ({ ...p, enabled: e.target.checked }))}
                            />
                            List my shop automatically on Google (ORVA public sitemap)
                        </label>
                        <button
                            type="submit"
                            disabled={saving || slugStatus.checking || !slugStatus.available}
                            className="btn-primary disabled:opacity-50"
                        >
                            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                            {saving ? "Saving..." : "Save & Publish to Google"}
                        </button>
                    </div>

                    {message ? (
                        <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 md:col-span-2">
                            {message}
                        </p>
                    ) : null}
                    {error ? (
                        <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 md:col-span-2">
                            {error}
                        </p>
                    ) : null}
                </form>
            )}
        </section>
    );
}
