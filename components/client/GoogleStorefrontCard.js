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
    Pencil,
    Save,
    Search,
    Sparkles,
    X,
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

const FIELD_DEFS = [
    {
        key: "shopName",
        label: "Shop / Business Name",
        placeholder: "e.g. Royal Garments & Boutique",
        required: true,
    },
    {
        key: "slug",
        label: "Custom Google Shop Link",
        placeholder: "royal-garments-hyderabad",
        isSlug: true,
        required: true,
    },
    {
        key: "category",
        label: "Business Category (Google Keyword)",
        placeholder: "e.g. Garment Shop, Hardware Showroom, Umrah Travels",
    },
    {
        key: "contactName",
        label: "Owner / Order Contact Name",
        placeholder: "e.g. Mohammed Aamir / Sales Desk",
    },
    {
        key: "phone",
        label: "Mobile / Call Number",
        placeholder: "e.g. +91 98765 43210",
    },
    {
        key: "whatsapp",
        label: "WhatsApp Order Number",
        placeholder: "e.g. +91 98765 43210",
    },
    {
        key: "city",
        label: "City",
        placeholder: "e.g. Hyderabad, Mumbai, Delhi, Bangalore",
    },
    {
        key: "area",
        label: "Area / Locality",
        placeholder: "e.g. Banjara Hills, Abids, Tolichowki",
    },
    {
        key: "address",
        label: "Full Shop Address",
        placeholder: "Shop No., Main Road, Landmark, City, Pincode",
        fullWidth: true,
    },
    {
        key: "googleMapsUrl",
        label: "Google Maps Link (Optional)",
        placeholder: "https://maps.google.com/...",
        fullWidth: true,
    },
    {
        key: "tagline",
        label: "Short Google Description / Tagline",
        placeholder: "Best ethnic wear, kurtis & men's garments with latest collection and home delivery.",
        fullWidth: true,
    },
];

export function GoogleStorefrontCard() {
    const [loading, setLoading] = useState(true);
    const [savingField, setSavingField] = useState(null); // field key or "all"
    const [savedFlash, setSavedFlash] = useState({});
    const [editingFields, setEditingFields] = useState({});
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

    const emptyForm = {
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
    };

    const [form, setForm] = useState(emptyForm);
    const [savedSnapshot, setSavedSnapshot] = useState(emptyForm);

    useEffect(() => {
        let active = true;
        async function load() {
            try {
                const res = await authedFetch("/api/client/google-storefront");
                const data = await res.json();
                if (!active) return;
                if (res.ok && data?.storefront) {
                    const sf = data.storefront;
                    const loaded = {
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
                    };
                    setForm(loaded);
                    setSavedSnapshot(loaded);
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
        }, 320);

        return () => {
            if (checkTimerRef.current) clearTimeout(checkTimerRef.current);
        };
    }, [form.slug, form.city, loading]);

    function handleFieldChange(key, val) {
        if (key === "shopName") {
            setForm((prev) => {
                const next = { ...prev, shopName: val };
                if (!slugTouched) {
                    const auto = clientSlugify(val);
                    if (auto) next.slug = auto;
                }
                return next;
            });
            return;
        }
        if (key === "slug") {
            setSlugTouched(true);
            const sanitized = String(val || "")
                .toLowerCase()
                .replace(/[^a-z0-9-]/g, "-")
                .replace(/-{2,}/g, "-")
                .slice(0, 64);
            setForm((prev) => ({ ...prev, slug: sanitized }));
            return;
        }
        setForm((prev) => ({ ...prev, [key]: val }));
    }

    function applySuggestion(suggestedSlug) {
        setSlugTouched(true);
        setForm((prev) => ({ ...prev, slug: suggestedSlug }));
    }

    function startEditing(key) {
        setError("");
        setMessage("");
        setEditingFields((prev) => ({ ...prev, [key]: true }));
    }

    function cancelEditing(key) {
        setError("");
        setForm((prev) => ({
            ...prev,
            [key]: savedSnapshot[key] ?? "",
        }));
        setEditingFields((prev) => {
            const next = { ...prev };
            delete next[key];
            return next;
        });
    }

    async function persistStorefront(triggerKey = "all", overrideForm = null) {
        const payloadForm = overrideForm || form;
        if (!slugStatus.available && (triggerKey === "slug" || triggerKey === "all")) {
            setError(slugStatus.reason || "Please choose an available shop link first.");
            return false;
        }

        setSavingField(triggerKey);
        setMessage("");
        setError("");

        try {
            const res = await authedFetch("/api/client/google-storefront", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    ...payloadForm,
                    slug: clientSlugify(payloadForm.slug),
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
                return false;
            }

            if (data?.storefront) {
                const sf = data.storefront;
                const synced = {
                    ...payloadForm,
                    slug: sf.slug,
                    url: sf.url,
                };
                setSlugTouched(true);
                setForm(synced);
                setSavedSnapshot(synced);

                if (triggerKey === "all") {
                    setEditingFields({});
                    setMessage(
                        `Published! Your Google storefront (${sf.url}) is live and synced with Google Sitemap (₹0 cost).`
                    );
                } else {
                    setEditingFields((prev) => {
                        const next = { ...prev };
                        delete next[triggerKey];
                        return next;
                    });
                    setSavedFlash((prev) => ({ ...prev, [triggerKey]: true }));
                    setTimeout(() => {
                        setSavedFlash((prev) => {
                            const next = { ...prev };
                            delete next[triggerKey];
                            return next;
                        });
                    }, 2200);
                }
            }
            return true;
        } catch (err) {
            setError(err?.message || "Network error while saving.");
            return false;
        } finally {
            setSavingField(null);
        }
    }

    async function handleToggleEnabled(checked) {
        const nextForm = { ...form, enabled: checked };
        setForm(nextForm);
        await persistStorefront("all", nextForm);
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

    const hasAnyEditing = Object.keys(editingFields).length > 0;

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
                        Tap <strong className="text-[var(--ink)]">Edit</strong> next to any field below to customize your shop name, link, mobile/WhatsApp number, address, or Google Maps link — then tap <strong className="text-[var(--ink)]">Save</strong> ({productCount} catalog items synced · ₹0 cost).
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
                <div className="mt-6">
                    <div className="grid gap-4 md:grid-cols-2">
                        {FIELD_DEFS.map((field) => {
                            const isEditing = Boolean(editingFields[field.key]);
                            const isSavingThis = savingField === field.key || savingField === "all";
                            const justSaved = Boolean(savedFlash[field.key]);
                            const rawValue = String(form[field.key] || "").trim();
                            const canSaveThis = field.isSlug
                                ? !slugStatus.checking && slugStatus.available && !isSavingThis
                                : !isSavingThis;

                            return (
                                <div
                                    key={field.key}
                                    className={`rounded-2xl border p-4 transition-all ${
                                        field.fullWidth ? "md:col-span-2" : ""
                                    } ${
                                        isEditing
                                            ? "border-blue-400 bg-blue-50/35 ring-2 ring-blue-500/20 shadow-sm"
                                            : "border-slate-200 bg-white hover:border-slate-300"
                                    }`}
                                >
                                    {/* Field Header with Clear Edit -> Save Button */}
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="flex min-w-0 items-center gap-2">
                                            <label className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                                                {field.label}
                                            </label>
                                            {justSaved ? (
                                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                                                    <Check className="h-3 w-3" /> Saved
                                                </span>
                                            ) : null}
                                        </div>

                                        <div className="flex shrink-0 items-center gap-1.5">
                                            {isEditing ? (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={() => cancelEditing(field.key)}
                                                        disabled={isSavingThis}
                                                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-slate-100 disabled:opacity-50"
                                                    >
                                                        <X className="h-3.5 w-3.5" />
                                                        Cancel
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => persistStorefront(field.key)}
                                                        disabled={!canSaveThis}
                                                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-500 disabled:opacity-50"
                                                    >
                                                        {isSavingThis ? (
                                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                        ) : (
                                                            <Save className="h-3.5 w-3.5" />
                                                        )}
                                                        {isSavingThis ? "Saving..." : "Save"}
                                                    </button>
                                                </>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() => startEditing(field.key)}
                                                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-extrabold text-blue-700 transition hover:bg-blue-100"
                                                >
                                                    <Pencil className="h-3.5 w-3.5" />
                                                    Edit
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {/* Field Body: Read View vs Active Input View */}
                                    {isEditing ? (
                                        <div className="mt-3">
                                            {field.isSlug ? (
                                                <div className="flex items-center overflow-hidden rounded-xl border border-blue-300 bg-white focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/20">
                                                    <span className="shrink-0 border-r border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-500">
                                                        orva.digital/shop/
                                                    </span>
                                                    <input
                                                        autoFocus
                                                        className="w-full px-3 py-2.5 text-sm font-semibold text-slate-900 outline-none"
                                                        placeholder={field.placeholder}
                                                        value={form.slug}
                                                        onChange={(e) => handleFieldChange("slug", e.target.value)}
                                                        onKeyDown={(e) => {
                                                            if (e.key === "Enter" && canSaveThis) {
                                                                e.preventDefault();
                                                                persistStorefront("slug");
                                                            }
                                                        }}
                                                    />
                                                </div>
                                            ) : (
                                                <input
                                                    autoFocus
                                                    className="w-full rounded-xl border border-blue-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                                                    placeholder={field.placeholder}
                                                    value={form[field.key] || ""}
                                                    onChange={(e) => handleFieldChange(field.key, e.target.value)}
                                                    onKeyDown={(e) => {
                                                        if (e.key === "Enter" && canSaveThis) {
                                                            e.preventDefault();
                                                            persistStorefront(field.key);
                                                        }
                                                    }}
                                                />
                                            )}

                                            {/* Live Availability Feedback for Custom Slug */}
                                            {field.isSlug ? (
                                                <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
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
                                                                            className="rounded-full bg-white px-2.5 py-1 text-xs font-bold text-blue-700 ring-1 ring-blue-300 transition hover:bg-blue-100"
                                                                        >
                                                                            {sug}
                                                                        </button>
                                                                    ))}
                                                                </div>
                                                            ) : null}
                                                        </div>
                                                    )}
                                                </div>
                                            ) : null}
                                        </div>
                                    ) : (
                                        <div
                                            onClick={() => startEditing(field.key)}
                                            role="button"
                                            tabIndex={0}
                                            onKeyDown={(e) => {
                                                if (e.key === "Enter" || e.key === " ") {
                                                    e.preventDefault();
                                                    startEditing(field.key);
                                                }
                                            }}
                                            className="mt-2.5 cursor-pointer rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm transition hover:bg-slate-100/80"
                                        >
                                            {field.isSlug ? (
                                                <p className="truncate font-semibold text-blue-700">
                                                    www.orva.digital/shop/{rawValue || "your-shop-name"}
                                                </p>
                                            ) : rawValue ? (
                                                <p className="break-words font-semibold text-slate-900">{rawValue}</p>
                                            ) : (
                                                <p className="italic text-slate-400">
                                                    Not added yet — tap Edit to enter {field.label.toLowerCase()}
                                                </p>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>

                    {/* Bottom Google Visibility Toggle & Publish All Action */}
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3.5">
                        <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-[var(--ink)]">
                            <input
                                type="checkbox"
                                checked={form.enabled}
                                onChange={(e) => handleToggleEnabled(e.target.checked)}
                                className="h-4 w-4 accent-blue-600"
                            />
                            List my shop automatically on Google (ORVA public sitemap · ₹0)
                        </label>

                        <button
                            type="button"
                            onClick={() => persistStorefront("all")}
                            disabled={savingField !== null || slugStatus.checking || !slugStatus.available}
                            className="btn-primary disabled:opacity-50"
                        >
                            {savingField === "all" ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                <Save className="h-4 w-4" />
                            )}
                            {savingField === "all"
                                ? "Publishing..."
                                : hasAnyEditing
                                    ? "Save All & Publish to Google"
                                    : "Save & Publish to Google"}
                        </button>
                    </div>

                    {message ? (
                        <p className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
                            {message}
                        </p>
                    ) : null}
                    {error ? (
                        <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
                            {error}
                        </p>
                    ) : null}
                </div>
            )}
        </section>
    );
}
