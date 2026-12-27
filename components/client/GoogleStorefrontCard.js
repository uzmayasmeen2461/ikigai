"use client";

import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, Globe, Loader2, MapPin, Save } from "lucide-react";
import { supabase } from "../../app/lib/supabase";

async function authedFetch(url, options = {}) {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    const headers = { ...(options.headers || {}) };
    if (token) headers.Authorization = `Bearer ${token}`;
    return fetch(url, { ...options, headers });
}

export function GoogleStorefrontCard() {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [copied, setCopied] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [productCount, setProductCount] = useState(0);
    const [form, setForm] = useState({
        shopName: "",
        category: "",
        city: "",
        area: "",
        address: "",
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
                    setForm({
                        shopName: data.storefront.shopName || "",
                        category: data.storefront.category || "",
                        city: data.storefront.city || "",
                        area: data.storefront.area || "",
                        address: data.storefront.address || "",
                        whatsapp: data.storefront.whatsapp || "",
                        tagline: data.storefront.tagline || "",
                        googleMapsUrl: data.storefront.googleMapsUrl || "",
                        slug: data.storefront.slug || "",
                        url: data.storefront.url || "",
                        enabled: data.storefront.enabled !== false,
                    });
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

    async function handleSave(e) {
        e.preventDefault();
        setSaving(true);
        setMessage("");
        setError("");
        try {
            const res = await authedFetch("/api/client/google-storefront", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(form),
            });
            const data = await res.json();
            if (!res.ok) {
                setError(data?.error || "Could not save Google Storefront settings.");
            } else if (data?.storefront) {
                setForm((prev) => ({
                    ...prev,
                    slug: data.storefront.slug,
                    url: data.storefront.url,
                }));
                setMessage("Saved! Your public shop page is now live and automatically included in ORVA's Google Sitemap (₹0 cost).");
            }
        } catch (err) {
            setError(err?.message || "Network error while saving.");
        } finally {
            setSaving(false);
        }
    }

    function copyUrl() {
        if (!form.url) return;
        navigator.clipboard?.writeText(form.url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    }

    return (
        <section className="dashboard-panel mt-6 p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <span className="dashboard-badge badge-green">100% Free Organic Google SEO</span>
                    <h2 className="mt-3 text-xl font-black text-[var(--ink)]">
                        Google-Indexed Storefront &amp; Maps Presence
                    </h2>
                    <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--mid)]">
                        Every business on ORVA automatically gets a public, Google-searchable shop page with LocalBusiness &amp; Product SEO schema ({productCount} catalog items synced) — no payment to Google required.
                    </p>
                </div>
                {form.url ? (
                    <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={copyUrl} className="btn-secondary">
                            {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                            {copied ? "Copied URL" : "Copy Shop Link"}
                        </button>
                        <a href={form.url} target="_blank" rel="noopener noreferrer" className="btn-primary">
                            <Globe className="h-4 w-4" />
                            View Live Shop
                            <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                    </div>
                ) : null}
            </div>

            {form.url ? (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm">
                    <div className="min-w-0">
                        <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">Your Public Google Storefront URL</p>
                        <p className="truncate font-semibold text-emerald-950">{form.url}</p>
                    </div>
                    <a
                        href="https://business.google.com/create"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-emerald-800 shadow-sm ring-1 ring-emerald-200 hover:bg-emerald-100"
                    >
                        <MapPin className="h-3.5 w-3.5" />
                        Add / Verify on Google Maps (Free)
                    </a>
                </div>
            ) : null}

            {loading ? (
                <div className="mt-6 flex items-center gap-2 text-sm text-[var(--mid)]">
                    <Loader2 className="h-4 w-4 animate-spin" /> Loading storefront settings...
                </div>
            ) : (
                <form onSubmit={handleSave} className="mt-6 grid gap-4 md:grid-cols-2">
                    <div>
                        <label className="text-xs font-bold uppercase tracking-wider text-[var(--mid)]">Shop / Business Name</label>
                        <input
                            className="input-field mt-1.5 w-full"
                            placeholder="e.g. Royal Garments & Boutique"
                            value={form.shopName}
                            onChange={(e) => setForm((p) => ({ ...p, shopName: e.target.value }))}
                            required
                        />
                    </div>
                    <div>
                        <label className="text-xs font-bold uppercase tracking-wider text-[var(--mid)]">Business Category (Google Keyword)</label>
                        <input
                            className="input-field mt-1.5 w-full"
                            placeholder="e.g. Garment Shop, Hardware Showroom, Umrah Travels"
                            value={form.category}
                            onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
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
                        <label className="text-xs font-bold uppercase tracking-wider text-[var(--mid)]">Area / Locality</label>
                        <input
                            className="input-field mt-1.5 w-full"
                            placeholder="e.g. Banjara Hills, Abids, Tolichowki"
                            value={form.area}
                            onChange={(e) => setForm((p) => ({ ...p, area: e.target.value }))}
                        />
                    </div>
                    <div>
                        <label className="text-xs font-bold uppercase tracking-wider text-[var(--mid)]">WhatsApp Order Number</label>
                        <input
                            className="input-field mt-1.5 w-full"
                            placeholder="e.g. +91 98765 43210"
                            value={form.whatsapp}
                            onChange={(e) => setForm((p) => ({ ...p, whatsapp: e.target.value }))}
                        />
                    </div>
                    <div>
                        <label className="text-xs font-bold uppercase tracking-wider text-[var(--mid)]">Google Maps Link (Optional)</label>
                        <input
                            className="input-field mt-1.5 w-full"
                            placeholder="https://maps.google.com/..."
                            value={form.googleMapsUrl}
                            onChange={(e) => setForm((p) => ({ ...p, googleMapsUrl: e.target.value }))}
                        />
                    </div>
                    <div className="md:col-span-2">
                        <label className="text-xs font-bold uppercase tracking-wider text-[var(--mid)]">Full Shop Address</label>
                        <input
                            className="input-field mt-1.5 w-full"
                            placeholder="Shop No., Main Road, Landmark, City"
                            value={form.address}
                            onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                        />
                    </div>
                    <div className="md:col-span-2">
                        <label className="text-xs font-bold uppercase tracking-wider text-[var(--mid)]">Short Google Description / Tagline</label>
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
                        <button type="submit" disabled={saving} className="btn-primary">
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
