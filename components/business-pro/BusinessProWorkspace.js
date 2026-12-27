"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { openTelegramShare, openWhatsAppShare } from "../../app/lib/directShare";
import {
    AlertTriangle,
    ArrowRight,
    BellRing,
    Camera,
    Check,
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    Clock,
    Copy,
    Download,
    ExternalLink,
    Eye,
    EyeOff,
    Film,
    Home,
    ImagePlus,
    Layers,
    Loader2,
    MessageCircle,
    Minus,
    Package,
    Plus,
    Printer,
    Receipt,
    RefreshCw,
    Search,
    Send,
    Settings,
    Share2,
    SlidersHorizontal,
    Smartphone,
    Sparkles,
    Trash2,
    Upload,
    Users,
    X,
} from "lucide-react";
import {
    DOC_TYPES,
    GST_SLABS,
    MARGIN_PRESETS,
    buildCustomerStatusMessage,
    buildInvoiceWhatsAppText,
    buildOverdueInvoiceWhatsAppText,
    buildPresetState,
    buildWhatsAppLink,
    calculateInvoiceTotals,
    calculateProductPricing,
    generateBrandedProductPosterDataUrl,
    generateTallySalesVoucherXml,
    generateZohoInvoicesCsv,
    getDocTypeConfig,
    getUncollectedDays,
    isInvoiceOverdue,
    makeCartVariantKey,
    parseInventoryCsv,
    parseTallyStockXml,
    round2,
    sampleServicePackagesCsv,
    sampleTallyStockXml,
} from "../../app/lib/businessPro";
import { optimizeSocialCaptionForSeo } from "../../app/lib/socialSeo";
import { formatINR } from "../../app/lib/pricing";
import { getAuthToken } from "../../app/lib/supabase";

const UNIVERSAL_STAGES = [
    { id: "received", label: "Logged", shortLabel: "Logged", nextBtn: "Start Work" },
    { id: "in_progress", label: "In Progress", shortLabel: "Working", nextBtn: "Mark Ready & Notify" },
    { id: "ready_pickup", label: "Ready", shortLabel: "Ready", nextBtn: "Mark Done" },
    { id: "delivered", label: "Completed", shortLabel: "Done", nextBtn: null },
];

const PAGE_SIZE = 24;

function downloadTextFile(filename, content, mime = "text/plain;charset=utf-8") {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

function compressImageFileToDataUrl(file, maxDim = 1280, quality = 0.86) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Could not read image file."));
        reader.onload = () => {
            const rawDataUrl = String(reader.result || "");
            const img = new Image();
            img.onerror = () => resolve(rawDataUrl);
            img.onload = () => {
                try {
                    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
                    const w = Math.max(1, Math.round((img.width || 1) * scale));
                    const h = Math.max(1, Math.round((img.height || 1) * scale));
                    const canvas = document.createElement("canvas");
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext("2d");
                    if (!ctx) return resolve(rawDataUrl);
                    ctx.fillStyle = "#ffffff";
                    ctx.fillRect(0, 0, w, h);
                    ctx.drawImage(img, 0, 0, w, h);
                    resolve(canvas.toDataURL("image/jpeg", quality));
                } catch {
                    resolve(rawDataUrl);
                }
            };
            img.src = rawDataUrl;
        };
        reader.readAsDataURL(file);
    });
}

function buildUniversalStarterState() {
    const base = buildPresetState("product");
    return {
        ...base,
        mode: "hybrid",
        profile: {
            ...base.profile,
            showroomName: "My Business Workspace",
            invoicePrefix: "ORV-26",
            uncollectedReminderDays: 2,
        },
        // Universal catalog comes 100% from Supabase `products` (shared with Products, Reel, Carousel & Story studios)
        products: [],
        productMeta: {},
    };
}

function makeCartLineFromProduct(product) {
    const lineId = `line-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    return {
        lineId,
        variantKey: makeCartVariantKey({
            productRefId: product.id,
            costPrice: product.costPrice,
            marginPct: product.marginPct,
            gstPct: product.gstPct,
        }),
        productRefId: product.id,
        itemType: product.itemType || "product",
        productId: product.productId,
        name: product.name,
        category: product.category,
        hsn: product.hsn,
        unit: product.unit || "Nos",
        qty: 1,
        costPrice: Number(product.costPrice || 0),
        marginPct: Number(product.marginPct || 0),
        minMarginPct: Number(product.minMarginPct ?? 5),
        gstPct: Number(product.gstPct || 0),
        discountAmount: 0,
    };
}

function mapSupabaseProductToCatalogItem(row, savedMeta = null) {
    const finalPrice = Math.max(0, Number(row.price || 0));
    const gstPct = Number(savedMeta?.gstPct ?? row.gst_pct ?? 18);
    const marginPct = Number(savedMeta?.marginPct ?? row.margin_pct ?? 15);
    const baseExclGst = gstPct > 0 ? round2(finalPrice / (1 + gstPct / 100)) : finalPrice;
    const derivedCost = marginPct > 0 ? round2(baseExclGst / (1 + marginPct / 100)) : baseExclGst;

    let costPrice = derivedCost;
    if (savedMeta && Number.isFinite(Number(savedMeta.costPrice))) {
        const metaSelling = calculateProductPricing({
            costPrice: savedMeta.costPrice,
            marginPct,
            gstPct,
        }).customerPriceInclGst;
        // Keep exact saved private cost when universal price still matches (within ₹2 rounding)
        if (Math.abs(metaSelling - finalPrice) <= 2 || finalPrice === 0) {
            costPrice = Number(savedMeta.costPrice);
        }
    }

    const rawImg = row.cleaned_image_url || row.image_url || "";
    const cleanImg = rawImg && !rawImg.startsWith("data:image/svg+xml") ? rawImg : "";

    return {
        id: String(row.id),
        orvaProductId: String(row.id),
        itemType: savedMeta?.itemType || row.item_type || "product",
        trackStock: savedMeta?.trackStock ?? (row.track_stock !== false),
        productId: row.product_code || row.sku || String(row.id).slice(0, 6).toUpperCase(),
        name: row.product_name || row.name || "Untitled Item",
        category: row.category || "General",
        hsn: savedMeta?.hsn || row.hsn_sac || "8301",
        unit: savedMeta?.unit || "Nos",
        costPrice,
        marginPct,
        minMarginPct: Number(savedMeta?.minMarginPct ?? row.min_margin_pct ?? 5),
        gstPct,
        stock: Number(row.stock ?? row.stock_quantity ?? 10),
        source: "ORVA Catalog",
        imageUrl: cleanImg,
        notes: row.notes || row.description || "",
        savedCaption: row.saved_caption || row.saved_instagram_caption || "",
    };
}

export function BusinessProWorkspace() {
    const [storageKey, setStorageKey] = useState("orva_business_pro_v5");
    const [state, setState] = useState(() => buildUniversalStarterState());
    const [hydrated, setHydrated] = useState(false);
    const [loadingCatalog, setLoadingCatalog] = useState(true);
    const [syncingCatalog, setSyncingCatalog] = useState(false);
    const [connections, setConnections] = useState({
        instagram: false,
        instagramName: "",
        facebook: false,
        facebookName: "",
    });
    const [activeView, setActiveView] = useState("home"); // "home" | "catalog" | "sales" | "customers"
    const [showProfit, setShowProfit] = useState(true);
    const [toast, setToast] = useState(null);

    // Catalog view state
    const [search, setSearch] = useState("");
    const [catalogCategory, setCatalogCategory] = useState("all"); // "all" | "__no_photo__" | categoryName
    const [catalogLimit, setCatalogLimit] = useState(PAGE_SIZE);
    const [editingProductId, setEditingProductId] = useState(null);
    const [showAddItem, setShowAddItem] = useState(false);
    const [showImportModal, setShowImportModal] = useState(false);
    const [showAutoMapModal, setShowAutoMapModal] = useState(false);
    const [autoMapRows, setAutoMapRows] = useState([]);
    const [autoMapScanning, setAutoMapScanning] = useState(false);
    const [autoMapSaving, setAutoMapSaving] = useState(false);
    const [autoMapDragging, setAutoMapDragging] = useState(false);
    const [autoMapProgress, setAutoMapProgress] = useState({ done: 0, total: 0 });
    const autoMapInputRef = useRef(null);
    const [publishItem, setPublishItem] = useState(null);
    const [publishCaption, setPublishCaption] = useState("");
    const [publishChannels, setPublishChannels] = useState({ instagram: true, facebook: true });
    const [publishPosterDataUrl, setPublishPosterDataUrl] = useState("");
    const [publishingSocial, setPublishingSocial] = useState(false);
    const [publishResult, setPublishResult] = useState(null);
    const [newItem, setNewItem] = useState({
        productId: "",
        name: "",
        category: "",
        hsn: "8301",
        unit: "Nos",
        costPrice: "1000",
        marginPct: "15",
        gstPct: "18",
        trackStock: true,
        stock: "20",
        imageUrl: "",
    });
    const fileInputRef = useRef(null);
    const patchTimersRef = useRef({});

    // Sales / Document Builder state
    const [salesSubTab, setSalesSubTab] = useState("builder"); // "builder" | "history"
    const [salesFilter, setSalesFilter] = useState("all"); // "all" | "invoices" | "quotes" | "overdue"
    const [salesLimit, setSalesLimit] = useState(PAGE_SIZE);
    const [docType, setDocType] = useState("tax_invoice");
    const [selectedCustomerId, setSelectedCustomerId] = useState("");
    const [addingCustomer, setAddingCustomer] = useState(false);
    const [newCustName, setNewCustName] = useState("");
    const [newCustPhone, setNewCustPhone] = useState("");
    const [supplyType, setSupplyType] = useState("intra_state");
    const [cart, setCart] = useState([]);
    const [advancePaidInput, setAdvancePaidInput] = useState("");
    const [paymentDueDate, setPaymentDueDate] = useState("2026-12-22");
    const [showItemPicker, setShowItemPicker] = useState(false);
    const [createdDocModal, setCreatedDocModal] = useState(null);

    // Customers & Order/Service Tracker state
    const [jobFilter, setJobFilter] = useState("active");
    const [jobSearch, setJobSearch] = useState("");
    const [showNewJob, setShowNewJob] = useState(false);
    const [showMessageLog, setShowMessageLog] = useState(false);
    const [whatsappPopup, setWhatsappPopup] = useState(null);
    const [newJob, setNewJob] = useState({
        customerName: "",
        customerPhone: "",
        jobType: "Order / Service",
        itemTitle: "",
        estimatedAmount: "2500",
        advancePaid: "500",
        expectedDate: "2026-12-20",
        notes: "",
    });

    // Settings modal
    const [showSettings, setShowSettings] = useState(false);

    const notify = (text) => {
        setToast(text);
        window.clearTimeout(window.__orvaBpProToast);
        window.__orvaBpProToast = window.setTimeout(() => setToast(null), 3400);
    };

    const fetchUniversalCatalog = async ({ showToast = false } = {}) => {
        setLoadingCatalog(true);
        try {
            const token = await getAuthToken();
            if (!token) return null;
            const res = await fetch("/api/business-pro", {
                headers: { Authorization: `Bearer ${token}` },
                cache: "no-store",
            });
            if (!res.ok) return null;
            const data = await res.json();
            if (data.connections) setConnections(data.connections);
            if (showToast) {
                setState((prev) => {
                    const metaMap = prev.productMeta || {};
                    const freshProducts = (data.sharedProducts || []).map((row) =>
                        mapSupabaseProductToCatalogItem(row, metaMap[String(row.id)])
                    );
                    return { ...prev, products: freshProducts };
                });
                notify(`Synced ${(data.sharedProducts || []).length} products from your universal ORVA catalog`);
            }
            return data;
        } catch {
            return null;
        } finally {
            setLoadingCatalog(false);
        }
    };

    // Hydrate per-user workspace + load 100% live universal ORVA catalog from Supabase
    useEffect(() => {
        let active = true;
        const init = async () => {
            let scopedKey = "orva_business_pro_v5";
            let legacyKey = "orva_business_pro_v4";
            let rawRows = [];

            const apiData = await fetchUniversalCatalog();
            if (!active) return;

            if (apiData?.userId) {
                scopedKey = `orva_business_pro_v5_${apiData.userId}`;
                legacyKey = `orva_business_pro_v4_${apiData.userId}`;
                rawRows = apiData.sharedProducts || [];
            }

            setStorageKey(scopedKey);

            let loaded = buildUniversalStarterState();
            try {
                const raw = window.localStorage.getItem(scopedKey) || window.localStorage.getItem(legacyKey);
                if (raw) {
                    const parsed = JSON.parse(raw);
                    if (parsed) {
                        const migratedMeta = { ...(parsed.productMeta || {}) };
                        for (const p of parsed.products || []) {
                            if (p?.orvaProductId && !migratedMeta[String(p.orvaProductId)]) {
                                migratedMeta[String(p.orvaProductId)] = {
                                    costPrice: p.costPrice,
                                    marginPct: p.marginPct,
                                    gstPct: p.gstPct,
                                    hsn: p.hsn,
                                    trackStock: p.trackStock,
                                    minMarginPct: p.minMarginPct,
                                    unit: p.unit,
                                    itemType: p.itemType,
                                };
                            }
                        }
                        loaded = {
                            ...loaded,
                            profile: parsed.profile || loaded.profile,
                            customers: parsed.customers || loaded.customers,
                            invoices: parsed.invoices || loaded.invoices,
                            jobs: parsed.jobs || loaded.jobs,
                            messages: parsed.messages || loaded.messages,
                            productMeta: migratedMeta,
                        };
                    }
                }
            } catch {}

            const universalProducts = rawRows.map((row) =>
                mapSupabaseProductToCatalogItem(row, loaded.productMeta?.[String(row.id)])
            );

            loaded = {
                ...loaded,
                products: universalProducts,
            };

            setState(loaded);
            setSelectedCustomerId(loaded.customers?.[0]?.id || "");
            setHydrated(true);
        };

        init();
        return () => {
            active = false;
            Object.values(patchTimersRef.current || {}).forEach((t) => window.clearTimeout(t));
        };
    }, []);

    useEffect(() => {
        if (!hydrated) return;
        try {
            // Store private business-pro state (without duplicating heavy products array; products live in Supabase!)
            const toPersist = {
                ...state,
                products: [],
            };
            window.localStorage.setItem(storageKey, JSON.stringify(toPersist));
        } catch {}
    }, [state, hydrated, storageKey]);

    const patchUniversalProduct = async (orvaProductId, fields = {}) => {
        if (!orvaProductId) return null;
        try {
            const token = await getAuthToken();
            if (!token) return null;
            const res = await fetch("/api/business-pro", {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ orvaProductId, ...fields }),
            });
            if (!res.ok) return null;
            const data = await res.json();
            return data.product || null;
        } catch {
            return null;
        }
    };

    const scheduleProductPatch = (product) => {
        if (!product?.orvaProductId) return;
        const pid = String(product.orvaProductId);
        if (patchTimersRef.current[pid]) {
            window.clearTimeout(patchTimersRef.current[pid]);
        }
        patchTimersRef.current[pid] = window.setTimeout(async () => {
            const calc = calculateProductPricing(product);
            await patchUniversalProduct(pid, {
                price: calc.customerPriceInclGst,
                stock: product.stock,
                name: product.name,
                category: product.category,
            });
        }, 450);
    };

    const insertItemsIntoUniversalCatalog = async (itemsToSync = []) => {
        if (!itemsToSync.length) return [];
        setSyncingCatalog(true);
        try {
            const token = await getAuthToken();
            if (!token) return [];
            const payloadItems = itemsToSync.map((item) => {
                const calc = calculateProductPricing(item);
                const cleanImg = item.imageUrl && !String(item.imageUrl).startsWith("data:image/svg+xml")
                    ? item.imageUrl
                    : "";
                return {
                    ...item,
                    imageUrl: cleanImg,
                    customerPriceInclGst: calc.customerPriceInclGst,
                };
            });
            const res = await fetch("/api/business-pro", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ action: "sync_products", items: payloadItems }),
            });
            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                notify(err.error || "Could not save items to ORVA catalog.");
                return [];
            }
            const data = await res.json();
            const insertedRows = data.synced || [];
            const nextMeta = {};
            const mappedProducts = insertedRows.map((row, idx) => {
                const src = itemsToSync[idx] || {};
                const meta = {
                    costPrice: Number(src.costPrice ?? 0),
                    marginPct: Number(src.marginPct ?? 15),
                    gstPct: Number(src.gstPct ?? 18),
                    hsn: src.hsn || "8301",
                    trackStock: src.trackStock !== false,
                    minMarginPct: Number(src.minMarginPct ?? 5),
                    unit: src.unit || "Nos",
                    itemType: src.itemType || "product",
                };
                nextMeta[String(row.id)] = meta;
                return mapSupabaseProductToCatalogItem(row, meta);
            });

            if (mappedProducts.length) {
                setState((prev) => ({
                    ...prev,
                    productMeta: { ...(prev.productMeta || {}), ...nextMeta },
                    products: [...mappedProducts, ...prev.products],
                }));
            }
            return mappedProducts;
        } catch {
            notify("Network error while saving items to ORVA catalog.");
            return [];
        } finally {
            setSyncingCatalog(false);
        }
    };

    // ============================================================
    // DERIVED METRICS & FILTERED LISTS
    // ============================================================

    const uncollectedThreshold = Math.max(1, Number(state.profile.uncollectedReminderDays || 2));

    const overdueDocs = useMemo(
        () => state.invoices.filter((inv) => isInvoiceOverdue(inv).overdue),
        [state.invoices]
    );

    const uncollectedJobs = useMemo(
        () => state.jobs.filter((j) => getUncollectedDays(j) >= uncollectedThreshold),
        [state.jobs, uncollectedThreshold]
    );

    const readyJobsCount = useMemo(
        () => state.jobs.filter((j) => j.stage === "ready_pickup").length,
        [state.jobs]
    );

    const pendingQuotes = useMemo(
        () => state.invoices.filter((inv) => inv.docType === "quotation" || inv.docType === "estimate" || inv.docType === "proforma"),
        [state.invoices]
    );

    const kpis = useMemo(() => {
        const finalInvoices = state.invoices.filter((inv) => !inv.docType || inv.docType === "tax_invoice");
        const sales = round2(finalInvoices.reduce((s, inv) => s + Number(inv.taxableSubtotal || 0), 0));
        const profit = round2(finalInvoices.reduce((s, inv) => s + Number(inv.totalProfit || 0), 0));
        const receivable = round2(
            state.invoices
                .filter((inv) => !inv.docType || inv.docType === "tax_invoice" || inv.docType === "proforma")
                .reduce((s, inv) => s + Number(inv.balanceDue || 0), 0)
        );
        return { sales, profit, receivable };
    }, [state.invoices]);

    const billTotals = useMemo(
        () => calculateInvoiceTotals(cart, { supplyType }),
        [cart, supplyType]
    );

    const effectiveAdvance = useMemo(() => {
        if (advancePaidInput === "") return billTotals.grandTotal;
        return Math.min(billTotals.grandTotal, Math.max(0, Number(advancePaidInput || 0)));
    }, [advancePaidInput, billTotals.grandTotal]);

    const effectiveBalance = useMemo(
        () => round2(Math.max(0, billTotals.grandTotal - effectiveAdvance)),
        [billTotals.grandTotal, effectiveAdvance]
    );

    const activeCustomer = useMemo(
        () => state.customers.find((c) => c.id === selectedCustomerId) || state.customers[0] || { name: "Walk-in Customer", phone: "" },
        [state.customers, selectedCustomerId]
    );

    const catalogCategories = useMemo(() => {
        const set = new Set();
        for (const p of state.products) {
            if (p.category) set.add(p.category);
        }
        return Array.from(set).slice(0, 8);
    }, [state.products]);

    const missingPhotoCount = useMemo(
        () => state.products.filter((p) => !p.imageUrl).length,
        [state.products]
    );

    const filteredCatalog = useMemo(() => {
        const q = search.trim().toLowerCase();
        return state.products.filter((p) => {
            if (catalogCategory === "__no_photo__" && p.imageUrl) return false;
            if (catalogCategory !== "all" && catalogCategory !== "__no_photo__" && p.category !== catalogCategory) {
                return false;
            }
            if (!q) return true;
            return (
                p.name.toLowerCase().includes(q) ||
                p.productId.toLowerCase().includes(q) ||
                (p.category || "").toLowerCase().includes(q)
            );
        });
    }, [state.products, search, catalogCategory]);

    const filteredSales = useMemo(() => {
        return state.invoices.filter((inv) => {
            if (salesFilter === "invoices") return !inv.docType || inv.docType === "tax_invoice";
            if (salesFilter === "quotes") return inv.docType === "quotation" || inv.docType === "estimate" || inv.docType === "proforma";
            if (salesFilter === "overdue") return isInvoiceOverdue(inv).overdue;
            return true;
        });
    }, [state.invoices, salesFilter]);

    const filteredJobs = useMemo(() => {
        const q = jobSearch.trim().toLowerCase();
        return state.jobs.filter((j) => {
            if (jobFilter === "ready_pickup" && j.stage !== "ready_pickup") return false;
            if (jobFilter === "delivered" && j.stage !== "delivered") return false;
            if (jobFilter === "active" && j.stage === "delivered") return false;
            if (!q) return true;
            return (
                (j.customerName || "").toLowerCase().includes(q) ||
                (j.customerPhone || "").toLowerCase().includes(q) ||
                (j.itemTitle || "").toLowerCase().includes(q) ||
                (j.jobNumber || "").toLowerCase().includes(q)
            );
        });
    }, [state.jobs, jobFilter, jobSearch]);

    const openPublishModal = (item) => {
        const calc = calculateProductPricing(item);
        const seoProd = {
            product_name: item.name,
            category: item.category,
            price: calc.customerPriceInclGst,
            notes: item.notes || `Available now at ${state.profile.showroomName}.`,
        };
        const baseDraft = `${item.name} — ${state.profile.showroomName}\nPrice: ${formatINR(calc.customerPriceInclGst)} (Incl. ${item.gstPct}% GST)\n${item.notes || ""}`.trim();
        const readyCaption = item.savedCaption
            ? item.savedCaption
            : optimizeSocialCaptionForSeo({
                caption: baseDraft,
                product: seoProd,
                businessName: state.profile.showroomName,
                platform: "instagram",
                format: "post",
            });

        setPublishItem(item);
        setPublishCaption(readyCaption);
        setPublishChannels({ instagram: true, facebook: true });
        setPublishResult(null);
        setPublishPosterDataUrl(item.imageUrl ? "" : generateBrandedProductPosterDataUrl(item, state.profile));
    };

    const handleBulkAutoMapFiles = async (fileList) => {
        const files = Array.from(fileList || []).filter((f) => f && f.type && f.type.startsWith("image/"));
        if (!files.length) return;

        setAutoMapScanning(true);
        const prepared = [];
        for (let i = 0; i < files.length; i += 1) {
            const file = files[i];
            const [uploadDataUrl, scanDataUrl] = await Promise.all([
                compressImageFileToDataUrl(file, 1280, 0.86),
                compressImageFileToDataUrl(file, 640, 0.78),
            ]);
            prepared.push({
                id: `map-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
                filename: file.name || `photo-${i + 1}.jpg`,
                uploadDataUrl,
                scanDataUrl,
                status: "scanning",
                action: "map",
                matchedProductId: "",
                confidence: "",
                matchReason: "AI is scanning photo...",
                title: "",
                category: "General",
                description: "",
                instagramCaption: "",
                facebookCaption: "",
                whatsappCopy: "",
                hashtags: "",
                applyTitle: false,
                include: true,
                expanded: false,
            });
        }

        setAutoMapRows((prev) => [...prepared, ...prev]);
        setAutoMapProgress({ done: 0, total: prepared.length });

        const token = await getAuthToken();
        if (!token) {
            setAutoMapScanning(false);
            return notify("Please sign in again to scan photos.");
        }

        const assignedIds = new Set();
        let completed = 0;

        for (const row of prepared) {
            try {
                const catalogSnapshot = state.products.map((p) => {
                    const calc = calculateProductPricing(p);
                    return {
                        id: p.orvaProductId || p.id,
                        productId: p.productId,
                        name: p.name,
                        category: p.category,
                        price: calc.customerPriceInclGst,
                        hasImage: Boolean(p.imageUrl) || assignedIds.has(String(p.orvaProductId || p.id)),
                    };
                });

                const res = await fetch("/api/business-pro/auto-map-photos", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                        imageDataUrl: row.scanDataUrl,
                        filename: row.filename,
                        products: catalogSnapshot,
                        businessName: state.profile.showroomName,
                    }),
                });
                const data = await res.json().catch(() => ({}));

                if (!res.ok) {
                    setAutoMapRows((prev) =>
                        prev.map((r) =>
                            r.id === row.id
                                ? { ...r, status: "error", matchReason: data.error || "Scan failed — pick product manually" }
                                : r
                        )
                    );
                } else {
                    const matchedId = data.matchedProductId ? String(data.matchedProductId) : "";
                    if (matchedId) assignedIds.add(matchedId);
                    setAutoMapRows((prev) =>
                        prev.map((r) =>
                            r.id === row.id
                                ? {
                                    ...r,
                                    status: "ready",
                                    action: matchedId ? "map" : "create",
                                    matchedProductId: matchedId,
                                    confidence: data.confidence || (matchedId ? "medium" : "low"),
                                    matchReason: data.matchReason || "",
                                    title: data.title || "",
                                    category: data.category || "General",
                                    description: data.description || "",
                                    instagramCaption: data.instagramCaption || "",
                                    facebookCaption: data.facebookCaption || data.instagramCaption || "",
                                    whatsappCopy: data.whatsappCopy || "",
                                    hashtags: data.hashtags || "",
                                }
                                : r
                        )
                    );
                }
            } catch {
                setAutoMapRows((prev) =>
                    prev.map((r) =>
                        r.id === row.id
                            ? { ...r, status: "error", matchReason: "Network error — pick product manually" }
                            : r
                    )
                );
            } finally {
                completed += 1;
                setAutoMapProgress({ done: completed, total: prepared.length });
            }
        }

        setAutoMapScanning(false);
    };

    const updateAutoMapRow = (rowId, patch) => {
        setAutoMapRows((prev) => prev.map((r) => (r.id === rowId ? { ...r, ...patch } : r)));
    };

    const removeAutoMapRow = (rowId) => {
        setAutoMapRows((prev) => prev.filter((r) => r.id !== rowId));
    };

    const handleApplyAutoMappings = async () => {
        const selected = autoMapRows.filter((r) => r.include && r.status !== "scanning");
        if (!selected.length) return notify("Select at least 1 scanned photo to save.");

        setAutoMapSaving(true);
        try {
            const token = await getAuthToken();
            if (!token) {
                setAutoMapSaving(false);
                return notify("Please sign in again to save photos.");
            }

            const allUpdated = [];
            const allCreated = [];
            const batchSize = 10;

            for (let i = 0; i < selected.length; i += batchSize) {
                const chunk = selected.slice(i, i + batchSize).map((r) => ({
                    action: r.action === "map" && r.matchedProductId ? "map" : "create",
                    productId: r.matchedProductId || null,
                    imageDataUrl: r.uploadDataUrl,
                    title: r.title,
                    category: r.category,
                    description: r.description,
                    instagramCaption: r.instagramCaption,
                    facebookCaption: r.facebookCaption || r.instagramCaption,
                    whatsappCopy: r.whatsappCopy,
                    hashtags: r.hashtags,
                    applyTitle: Boolean(r.applyTitle),
                }));

                const res = await fetch("/api/business-pro/auto-map-photos", {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({ mappings: chunk }),
                });
                const data = await res.json().catch(() => ({}));
                if (res.ok) {
                    if (Array.isArray(data.updatedProducts)) allUpdated.push(...data.updatedProducts);
                    if (Array.isArray(data.createdProducts)) allCreated.push(...data.createdProducts);
                }
            }

            if (allUpdated.length || allCreated.length) {
                setState((prev) => {
                    const updatedById = new Map(allUpdated.map((row) => [String(row.id), row]));
                    const nextExisting = prev.products.map((p) => {
                        const fresh = updatedById.get(String(p.orvaProductId || p.id));
                        if (!fresh) return p;
                        return mapSupabaseProductToCatalogItem(fresh, prev.productMeta?.[String(fresh.id)]);
                    });
                    const newMapped = allCreated.map((row) => mapSupabaseProductToCatalogItem(row, null));
                    return {
                        ...prev,
                        products: [...newMapped, ...nextExisting],
                    };
                });

                const parts = [];
                if (allUpdated.length) parts.push(`mapped ${allUpdated.length} photo${allUpdated.length === 1 ? "" : "s"}`);
                if (allCreated.length) parts.push(`created ${allCreated.length} new product${allCreated.length === 1 ? "" : "s"}`);
                notify(`AI ${parts.join(" & ")} with titles & captions across ORVA ✓`);
                setAutoMapRows([]);
                setShowAutoMapModal(false);
            } else {
                notify("Could not save photo mappings. Please try again.");
            }
        } catch {
            notify("Network error while saving photos.");
        } finally {
            setAutoMapSaving(false);
        }
    };

    const handlePublishToSocial = async () => {
        if (!publishItem || publishingSocial) return;
        const selectedChannels = [];
        if (publishChannels.instagram) selectedChannels.push("instagram");
        if (publishChannels.facebook) selectedChannels.push("facebook");
        if (!selectedChannels.length) {
            return notify("Select Instagram, Facebook, or both before publishing.");
        }

        setPublishingSocial(true);
        setPublishResult(null);
        try {
            const token = await getAuthToken();
            if (!token) {
                setPublishResult({ ok: false, message: "Please sign in again to publish." });
                return;
            }
            const res = await fetch("/api/business-pro/publish", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    orvaProductId: publishItem.orvaProductId || publishItem.id,
                    caption: publishCaption,
                    channels: selectedChannels,
                    generatedPosterDataUrl: !publishItem.imageUrl ? publishPosterDataUrl : "",
                }),
            });
            const data = await res.json().catch(() => ({}));
            setPublishResult(data);

            if (data.savedImageUrl) {
                const updatedImg = data.savedImageUrl;
                setState((prev) => ({
                    ...prev,
                    products: prev.products.map((p) =>
                        p.id === publishItem.id ? { ...p, imageUrl: updatedImg } : p
                    ),
                }));
                setPublishItem((prev) => (prev ? { ...prev, imageUrl: updatedImg } : prev));
                setPublishPosterDataUrl("");
            }

            if (data.ok) {
                notify(data.message || "Published to Instagram & Facebook!");
            }
        } catch {
            setPublishResult({ ok: false, message: "Network error while publishing. Please try again." });
        } finally {
            setPublishingSocial(false);
        }
    };

    // ============================================================
    // VARIANT-AWARE CART ACTIONS (THE EXACT REQUESTED FIX!)
    // ============================================================

    const addToBill = (product) => {
        const incomingKey = makeCartVariantKey({
            productRefId: product.id,
            costPrice: product.costPrice,
            marginPct: product.marginPct,
            gstPct: product.gstPct,
        });

        let addedAsNewVariant = false;
        setCart((prev) => {
            const exactIdx = prev.findIndex((item) => {
                const key = item.variantKey || makeCartVariantKey(item);
                return key === incomingKey;
            });
            if (exactIdx >= 0) {
                return prev.map((item, i) => (i === exactIdx ? { ...item, qty: item.qty + 1 } : item));
            }
            const hasSameProductDifferentTerms = prev.some((item) => item.productRefId === product.id);
            addedAsNewVariant = hasSameProductDifferentTerms;
            return [...prev, makeCartLineFromProduct(product)];
        });

        notify(
            addedAsNewVariant
                ? `Added "${product.name}" as a separate line (${product.marginPct}% margin, ${product.gstPct}% GST)`
                : `Added "${product.name}" to bill`
        );
    };

    const cartInfoForProduct = (product) => {
        const currentKey = makeCartVariantKey({
            productRefId: product.id,
            costPrice: product.costPrice,
            marginPct: product.marginPct,
            gstPct: product.gstPct,
        });
        const matches = cart.filter((c) => c.productRefId === product.id);
        const totalQty = matches.reduce((s, c) => s + Number(c.qty || 0), 0);
        const exactMatch = matches.some((c) => (c.variantKey || makeCartVariantKey(c)) === currentKey);
        return { totalQty, variantCount: matches.length, hasDifferentTermsInCart: matches.length > 0 && !exactMatch };
    };

    const adjustCartQty = (lineId, delta) => {
        setCart((prev) =>
            prev
                .map((item) => (item.lineId === lineId ? { ...item, qty: item.qty + delta } : item))
                .filter((item) => item.qty > 0)
        );
    };

    const updateCartLineField = (lineId, field, val) => {
        setCart((prev) =>
            prev.map((item) => {
                if (item.lineId !== lineId) return item;
                const updated = { ...item, [field]: Number(val) };
                updated.variantKey = makeCartVariantKey(updated);
                return updated;
            })
        );
    };

    const removeCartLine = (lineId) => {
        setCart((prev) => prev.filter((item) => item.lineId !== lineId));
    };

    // ============================================================
    // CATALOG / DOCUMENT / CUSTOMER HANDLERS
    // ============================================================

    const updateProduct = (id, field, value) => {
        let updatedProduct = null;
        setState((prev) => {
            const nextProducts = prev.products.map((p) => {
                if (p.id !== id) return p;
                updatedProduct = { ...p, [field]: value };
                return updatedProduct;
            });
            const existingMeta = prev.productMeta?.[id] || {};
            const nextMeta = updatedProduct
                ? {
                    ...prev.productMeta,
                    [id]: {
                        ...existingMeta,
                        costPrice: updatedProduct.costPrice,
                        marginPct: updatedProduct.marginPct,
                        gstPct: updatedProduct.gstPct,
                        hsn: updatedProduct.hsn,
                        trackStock: updatedProduct.trackStock,
                        minMarginPct: updatedProduct.minMarginPct,
                        unit: updatedProduct.unit,
                        itemType: updatedProduct.itemType,
                    },
                }
                : prev.productMeta;
            return {
                ...prev,
                products: nextProducts,
                productMeta: nextMeta,
            };
        });
        if (updatedProduct && ["costPrice", "marginPct", "gstPct", "stock", "name", "category"].includes(field)) {
            scheduleProductPatch(updatedProduct);
        }
    };

    const handlePhotoPick = (file, targetId = null) => {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async () => {
            const dataUrl = String(reader.result || "");
            if (targetId) {
                updateProduct(targetId, "imageUrl", dataUrl);
                if (publishItem && publishItem.id === targetId) {
                    setPublishItem((prev) => (prev ? { ...prev, imageUrl: dataUrl } : prev));
                    setPublishPosterDataUrl("");
                }
                notify("Uploading photo to universal ORVA catalog...");
                const updated = await patchUniversalProduct(targetId, { imageUrl: dataUrl });
                const savedUrl = updated?.cleaned_image_url || updated?.image_url || dataUrl;
                updateProduct(targetId, "imageUrl", savedUrl);
                if (publishItem && publishItem.id === targetId) {
                    setPublishItem((prev) => (prev ? { ...prev, imageUrl: savedUrl } : prev));
                }
                notify("Photo saved everywhere (Products, Reel, Carousel & Story Studios) ✓");
            } else {
                setNewItem((prev) => ({ ...prev, imageUrl: dataUrl }));
            }
        };
        reader.readAsDataURL(file);
    };

    const handleDeleteProduct = async (product) => {
        if (!product?.orvaProductId) return;
        if (typeof window !== "undefined" && !window.confirm(`Remove "${product.name}" from your universal ORVA catalog?`)) {
            return;
        }
        try {
            const token = await getAuthToken();
            if (!token) return;
            const res = await fetch(`/api/business-pro?id=${encodeURIComponent(product.orvaProductId)}`, {
                method: "DELETE",
                headers: { Authorization: `Bearer ${token}` },
            });
            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                return notify(err.error || "Could not remove product.");
            }
            setState((prev) => ({
                ...prev,
                products: prev.products.filter((p) => p.id !== product.id),
            }));
            setCart((prev) => prev.filter((c) => c.productRefId !== product.id));
            notify(`Removed "${product.name}" from ORVA catalog`);
        } catch {
            notify("Could not remove product.");
        }
    };

    const handleCreateItem = async (e) => {
        e.preventDefault();
        if (!newItem.name.trim()) return;
        const sku = newItem.productId.trim() || `ITM-${state.products.length + 101}`;
        const created = {
            itemType: newItem.trackStock ? "product" : "service",
            trackStock: Boolean(newItem.trackStock),
            productId: sku,
            name: newItem.name.trim(),
            category: newItem.category.trim() || "General",
            hsn: newItem.hsn.trim() || (newItem.trackStock ? "8301" : "9985"),
            unit: newItem.unit.trim() || (newItem.trackStock ? "Nos" : "Unit"),
            costPrice: Math.max(0, Number(newItem.costPrice || 0)),
            marginPct: Math.max(0, Number(newItem.marginPct || 15)),
            minMarginPct: 5,
            gstPct: Number(newItem.gstPct || 18),
            stock: newItem.trackStock ? Math.max(0, Number(newItem.stock || 0)) : 999,
            source: "ORVA Catalog",
            imageUrl: newItem.imageUrl || "",
            notes: "",
        };
        setShowAddItem(false);
        setNewItem({ productId: "", name: "", category: "", hsn: "8301", unit: "Nos", costPrice: "1000", marginPct: "15", gstPct: "18", trackStock: true, stock: "20", imageUrl: "" });
        const inserted = await insertItemsIntoUniversalCatalog([created]);
        if (inserted.length) {
            notify(`Saved "${created.name}" — now live in Products, Reel, Carousel & Story Studios ✓`);
        }
    };

    const handleImportFile = async (file) => {
        if (!file) return;
        const text = await file.text();
        const isXml = file.name.toLowerCase().endsWith(".xml") || text.trim().startsWith("<");
        const imported = (isXml ? parseTallyStockXml(text) : parseInventoryCsv(text, "Imported")).map((i) => ({
            ...i,
            imageUrl: i.imageUrl && !String(i.imageUrl).startsWith("data:image/svg+xml") ? i.imageUrl : "",
            trackStock: i.itemType !== "service",
        }));
        if (!imported.length) return notify("Could not read rows from that file. Try our sample file.");
        setShowImportModal(false);
        const inserted = await insertItemsIntoUniversalCatalog(imported);
        if (inserted.length) {
            notify(`Imported ${inserted.length} items into universal ORVA catalog ✓`);
        }
    };

    const handleSampleImport = async (kind) => {
        const imported = (kind === "tally"
            ? parseTallyStockXml(sampleTallyStockXml())
            : parseInventoryCsv(sampleServicePackagesCsv(), "Sample CSV")
        ).map((i) => ({
            ...i,
            imageUrl: "",
            trackStock: i.itemType !== "service",
        }));
        setShowImportModal(false);
        const inserted = await insertItemsIntoUniversalCatalog(imported);
        if (inserted.length) {
            notify(`Imported ${inserted.length} sample items into universal ORVA catalog ✓`);
        }
    };

    const handleSaveQuickCustomer = () => {
        if (!newCustName.trim()) return;
        const created = {
            id: `cust-${Date.now()}`,
            name: newCustName.trim(),
            phone: newCustPhone.trim(),
            gstin: "",
            city: state.profile.state,
        };
        setState((prev) => ({ ...prev, customers: [created, ...prev.customers] }));
        setSelectedCustomerId(created.id);
        setNewCustName("");
        setNewCustPhone("");
        setAddingCustomer(false);
        notify(`Saved customer ${created.name}`);
    };

    const handleGenerateDocument = () => {
        if (!cart.length) return notify("Add at least 1 item to the bill first");
        const cfg = getDocTypeConfig(docType);
        const isQuoteOrEst = docType === "estimate" || docType === "quotation";
        const invoiceNumber = `${state.profile.invoicePrefix || "ORV-26"}-${cfg.prefix}-${String(state.invoices.length + 1).padStart(4, "0")}`;
        const paidNow = isQuoteOrEst ? 0 : effectiveAdvance;
        const balNow = isQuoteOrEst ? billTotals.grandTotal : effectiveBalance;

        const doc = {
            id: `inv-${Date.now()}`,
            docType,
            invoiceNumber,
            date: new Date().toISOString().slice(0, 10),
            dueDate: !isQuoteOrEst && balNow > 0 ? paymentDueDate : "",
            validUntil: isQuoteOrEst ? paymentDueDate : "",
            customerName: activeCustomer.name,
            customerPhone: activeCustomer.phone || "",
            customerGstin: activeCustomer.gstin || "",
            supplyType,
            advancePaid: paidNow,
            balanceDue: balNow,
            ...billTotals,
            createdAt: new Date().toISOString(),
        };

        const msg = {
            id: `msg-${Date.now()}`,
            createdAt: new Date().toISOString(),
            customerName: doc.customerName,
            customerPhone: doc.customerPhone,
            trigger: `${cfg.shortLabel} · ${doc.invoiceNumber}`,
            status: "ready",
            body: buildInvoiceWhatsAppText(doc, state.profile),
        };

        const stockUpdates = [];
        setState((prev) => ({
            ...prev,
            invoices: [doc, ...prev.invoices],
            products: cfg.deductsStock
                ? prev.products.map((p) => {
                    if (!p.trackStock) return p;
                    const billedQty = cart
                        .filter((c) => c.productRefId === p.id)
                        .reduce((sum, c) => sum + Number(c.qty || 0), 0);
                    if (billedQty <= 0) return p;
                    const nextStock = Math.max(0, Number(p.stock || 0) - billedQty);
                    if (p.orvaProductId) stockUpdates.push({ id: p.orvaProductId, stock: nextStock });
                    return { ...p, stock: nextStock };
                })
                : prev.products,
            messages: [msg, ...prev.messages],
        }));

        stockUpdates.forEach((u) => {
            patchUniversalProduct(u.id, { stock: u.stock });
        });

        setCart([]);
        setAdvancePaidInput("");
        setSalesSubTab("history");
        setCreatedDocModal(doc);
        setActiveView("sales");
        notify(`${cfg.label} ${invoiceNumber} created!`);
    };

    const duplicateInvoiceToCart = (inv) => {
        if (!Array.isArray(inv?.lines) || !inv.lines.length) return;
        const cloned = inv.lines.map((l, idx) => ({
            lineId: `line-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
            variantKey: makeCartVariantKey({
                productRefId: l.productRefId || l.productId || `dup-${idx}`,
                costPrice: l.costPrice,
                marginPct: l.marginPct,
                gstPct: l.gstPct,
            }),
            productRefId: l.productRefId || l.productId || `dup-${idx}`,
            itemType: l.itemType || "product",
            productId: l.productId || "",
            name: l.name,
            category: l.category || "General",
            hsn: l.hsn || "8301",
            unit: l.unit || "Nos",
            qty: Number(l.qty || 1),
            costPrice: Number(l.costPrice || 0),
            marginPct: Number(l.marginPct || 15),
            minMarginPct: Number(l.minMarginPct ?? 5),
            gstPct: Number(l.gstPct || 18),
            discountAmount: Number(l.discountAmount || 0),
        }));
        setCart(cloned);
        setDocType(inv.docType || "tax_invoice");
        setSalesSubTab("builder");
        setActiveView("sales");
        notify(`Loaded ${cloned.length} item(s) from ${inv.invoiceNumber} into Bill Builder`);
    };

    const markJobPaid = (jobId) => {
        setState((prev) => ({
            ...prev,
            jobs: prev.jobs.map((j) =>
                j.id === jobId ? { ...j, advancePaid: Number(j.estimatedAmount || 0) } : j
            ),
        }));
        notify("Balance cleared — Marked Paid ✓");
    };

    const convertDocToTaxInvoice = (sourceDoc) => {
        const invoiceNumber = `${state.profile.invoicePrefix || "ORV-26"}-INV-${String(state.invoices.length + 1).padStart(4, "0")}`;
        const converted = {
            ...sourceDoc,
            id: `inv-${Date.now()}`,
            docType: "tax_invoice",
            invoiceNumber,
            date: new Date().toISOString().slice(0, 10),
            dueDate: paymentDueDate,
            validUntil: "",
            convertedFrom: sourceDoc.invoiceNumber,
            createdAt: new Date().toISOString(),
        };
        setState((prev) => ({ ...prev, invoices: [converted, ...prev.invoices] }));
        setCreatedDocModal(converted);
        notify(`Converted ${sourceDoc.invoiceNumber} → Tax Invoice ${invoiceNumber}`);
    };

    const markInvoicePaid = (invoiceId) => {
        setState((prev) => ({
            ...prev,
            invoices: prev.invoices.map((inv) =>
                inv.id === invoiceId ? { ...inv, advancePaid: inv.grandTotal, balanceDue: 0 } : inv
            ),
        }));
        notify("Marked Paid in Full ✓");
    };

    const sendOverdueBillReminder = (invoice) => {
        const msg = {
            id: `msg-${Date.now()}`,
            createdAt: new Date().toISOString(),
            customerName: invoice.customerName,
            customerPhone: invoice.customerPhone,
            trigger: `Overdue Payment · ${invoice.invoiceNumber}`,
            status: "ready",
            body: buildOverdueInvoiceWhatsAppText(invoice, state.profile),
        };
        setState((prev) => ({ ...prev, messages: [msg, ...prev.messages] }));
        setWhatsappPopup(msg);
    };

    const handleCreateJob = (e) => {
        e.preventDefault();
        if (!newJob.customerName.trim() || !newJob.itemTitle.trim()) return;
        const jobNumber = `TRK-${2600 + state.jobs.length + 1}`;
        const created = {
            id: `job-${Date.now()}`,
            jobNumber,
            customerName: newJob.customerName.trim(),
            customerPhone: newJob.customerPhone.trim(),
            jobType: newJob.jobType.trim() || "Order / Service",
            itemTitle: newJob.itemTitle.trim(),
            stage: "received",
            estimatedAmount: Math.max(0, Number(newJob.estimatedAmount || 0)),
            advancePaid: Math.max(0, Number(newJob.advancePaid || 0)),
            expectedDate: newJob.expectedDate,
            notes: newJob.notes.trim(),
            createdAt: new Date().toISOString(),
        };
        const msg = {
            id: `msg-${Date.now()}`,
            createdAt: new Date().toISOString(),
            customerName: created.customerName,
            customerPhone: created.customerPhone,
            trigger: `Logged · ${created.jobNumber}`,
            status: "ready",
            body: buildCustomerStatusMessage({ job: created, profile: state.profile, mode: "hybrid" }),
        };
        setState((prev) => ({
            ...prev,
            jobs: [created, ...prev.jobs],
            messages: [msg, ...prev.messages],
        }));
        setShowNewJob(false);
        setNewJob({ customerName: "", customerPhone: "", jobType: "Order / Service", itemTitle: "", estimatedAmount: "2500", advancePaid: "500", expectedDate: "2026-12-20", notes: "" });
        setWhatsappPopup(msg);
    };

    const advanceJobStage = (job, nextStage) => {
        const nowIso = new Date().toISOString();
        const updated = {
            ...job,
            stage: nextStage,
            updatedAt: nowIso,
            readyAt: nextStage === "ready_pickup" ? nowIso : job.readyAt,
        };
        const stObj = UNIVERSAL_STAGES.find((s) => s.id === nextStage) || UNIVERSAL_STAGES[0];
        const msg = {
            id: `msg-${Date.now()}`,
            createdAt: nowIso,
            customerName: job.customerName,
            customerPhone: job.customerPhone,
            trigger: `${stObj.shortLabel} · ${job.jobNumber}`,
            status: "ready",
            body: buildCustomerStatusMessage({ job: updated, profile: state.profile, mode: "hybrid", stageOverride: nextStage }),
        };
        setState((prev) => ({
            ...prev,
            jobs: prev.jobs.map((j) => (j.id === job.id ? updated : j)),
            messages: [msg, ...prev.messages],
        }));
        if (nextStage === "ready_pickup" || nextStage === "delivered") {
            setWhatsappPopup(msg);
        } else {
            notify(`${job.jobNumber} updated to ${stObj.shortLabel}`);
        }
    };

    const sendJobReminder = (job, mode = "auto") => {
        const bal = Math.max(0, Number(job.estimatedAmount || 0) - Number(job.advancePaid || 0));
        const uncollectedDays = getUncollectedDays(job);
        const reminderType = mode === "uncollected"
            ? "uncollected_followup"
            : mode === "payment"
                ? "payment_followup"
                : uncollectedDays >= uncollectedThreshold
                    ? "uncollected_followup"
                    : job.stage === "ready_pickup"
                        ? "pickup_followup"
                        : bal > 0
                            ? "payment_followup"
                            : "pickup_followup";
        const msg = {
            id: `msg-${Date.now()}`,
            createdAt: new Date().toISOString(),
            customerName: job.customerName,
            customerPhone: job.customerPhone,
            trigger: `${reminderType === "uncollected_followup" ? `Not Collected (${uncollectedDays}d)` : reminderType === "payment_followup" ? "Balance Reminder" : "Ready Alert"} · ${job.jobNumber}`,
            status: "ready",
            body: buildCustomerStatusMessage({ job, profile: state.profile, mode: "hybrid", reminderType }),
        };
        setState((prev) => ({ ...prev, messages: [msg, ...prev.messages] }));
        setWhatsappPopup(msg);
    };

    const copyText = async (text) => {
        try {
            await navigator.clipboard.writeText(text);
            notify("Copied!");
        } catch {}
    };

    const stageIdx = (id) => Math.max(0, UNIVERSAL_STAGES.findIndex((s) => s.id === id));
    const activeDocConfig = getDocTypeConfig(docType);

    return (
        <div className="orva-light-scope pb-28 text-slate-900 sm:pb-24">
            <style>{`
                @media print {
                    body * { visibility: hidden !important; }
                    #orva-pro-invoice-print, #orva-pro-invoice-print * { visibility: visible !important; }
                    #orva-pro-invoice-print { position: fixed !important; inset: 0 !important; background: #fff !important; padding: 28px !important; z-index: 99999 !important; border: none !important; box-shadow: none !important; }
                }
            `}</style>

            {toast && (
                <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900/95 px-5 py-2.5 text-xs font-bold text-white shadow-xl backdrop-blur-md sm:bottom-6">
                    <span className="inline-flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        {toast}
                    </span>
                </div>
            )}

            <div className="mx-auto w-full max-w-[1440px] space-y-6">
                {/* ===================================================== */}
                {/* UNIVERSAL LIQUID HEADER — 4 CLEAN SCREENS             */}
                {/* ===================================================== */}
                <div className="dashboard-panel p-5 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="min-w-0">
                            <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--accent)]">
                                Business Pro Studio
                            </p>
                            <h2 className="mt-0.5 truncate text-2xl font-extrabold tracking-tight text-[var(--ink)] sm:text-3xl">
                                {state.profile.showroomName}
                            </h2>
                        </div>

                        <div className="flex shrink-0 items-center gap-2.5">
                            <button
                                type="button"
                                onClick={() => setShowProfit((v) => !v)}
                                className="inline-flex items-center gap-2 rounded-full border border-emerald-200/90 bg-emerald-50 px-4 py-2 text-sm font-extrabold text-emerald-800 transition hover:bg-emerald-100"
                                title="Hide or show private cost & profit numbers"
                            >
                                {showProfit ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                                <span>{showProfit ? `Profit ${formatINR(kpis.profit)}` : "Hidden"}</span>
                            </button>

                            <button
                                type="button"
                                onClick={() => setShowSettings(true)}
                                className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-100"
                                title="Business Settings & Tally/Zoho Export"
                            >
                                <Settings className="h-5 w-5" />
                            </button>
                        </div>
                    </div>

                    {/* 4 Crystal-Clear Navigation Tabs */}
                    <div className="mt-5 grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1.5 sm:grid-cols-4">
                        {[
                            { id: "home", label: "Overview", icon: Home, badge: overdueDocs.length + uncollectedJobs.length, badgeTone: "bg-rose-600" },
                            { id: "catalog", label: "Catalog & Photos", icon: Package, badge: state.products.length, badgeTone: "bg-slate-800" },
                            { id: "sales", label: "Bills & Quotes", icon: Receipt, badge: cart.length, badgeTone: "bg-blue-600" },
                            { id: "customers", label: "Orders & Alerts", icon: Users, badge: readyJobsCount, badgeTone: "bg-emerald-600" },
                        ].map((tab) => {
                            const Icon = tab.icon;
                            const active = activeView === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setActiveView(tab.id)}
                                    className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl px-2 py-3 text-xs font-extrabold transition sm:text-sm ${
                                        active
                                            ? "bg-slate-950 text-white shadow-md"
                                            : "text-slate-700 hover:bg-white hover:text-slate-950"
                                    }`}
                                >
                                    <Icon className="h-4 w-4 shrink-0" />
                                    <span className="truncate">{tab.label}</span>
                                    {tab.badge > 0 && (
                                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-black text-white ${tab.badgeTone}`}>
                                            {tab.badge}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>

                    {/* ALWAYS-VISIBLE BIG PRIMARY ACTION BAR — ZERO HUNTING FOR BEGINNERS */}
                    <div className="mt-5 rounded-2xl border border-blue-200/80 bg-blue-50/60 p-4">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-black uppercase tracking-wider text-blue-800">
                                Quick Actions — Tap Any Button Below to Start
                            </p>
                            <span className="text-xs font-semibold text-slate-600">
                                Step 1: Upload Sheet → Step 2: Upload Photos → Step 3: Create Bill or Publish
                            </span>
                        </div>
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                            <button
                                type="button"
                                onClick={() => { setActiveView("catalog"); setShowImportModal(true); }}
                                className="flex cursor-pointer items-center gap-3 rounded-2xl bg-blue-600 px-4 py-3.5 text-left text-white shadow-md shadow-blue-600/25 transition hover:bg-blue-700 active:scale-[0.98]"
                            >
                                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20">
                                    <Upload className="h-5 w-5" />
                                </span>
                                <div className="min-w-0">
                                    <span className="block text-sm font-black leading-tight">1. Upload Excel / CSV</span>
                                    <span className="mt-0.5 block text-[11px] font-medium text-blue-100">Import Tally or Excel sheet</span>
                                </div>
                            </button>

                            <button
                                type="button"
                                onClick={() => { setActiveView("catalog"); setShowAutoMapModal(true); }}
                                className="flex cursor-pointer items-center gap-3 rounded-2xl bg-indigo-600 px-4 py-3.5 text-left text-white shadow-md shadow-indigo-600/25 transition hover:bg-indigo-700 active:scale-[0.98]"
                            >
                                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20">
                                    <Camera className="h-5 w-5" />
                                </span>
                                <div className="min-w-0">
                                    <span className="block text-sm font-black leading-tight">2. Upload Photos (AI)</span>
                                    <span className="mt-0.5 block text-[11px] font-medium text-indigo-100">Auto-match pics to items</span>
                                </div>
                            </button>

                            <button
                                type="button"
                                onClick={() => { setActiveView("sales"); setSalesSubTab("builder"); }}
                                className="flex cursor-pointer items-center gap-3 rounded-2xl bg-emerald-600 px-4 py-3.5 text-left text-white shadow-md shadow-emerald-600/25 transition hover:bg-emerald-700 active:scale-[0.98]"
                            >
                                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20">
                                    <Receipt className="h-5 w-5" />
                                </span>
                                <div className="min-w-0">
                                    <span className="block text-sm font-black leading-tight">3. Create Bill / Quote</span>
                                    <span className="mt-0.5 block text-[11px] font-medium text-emerald-100">GST invoice &amp; profit</span>
                                </div>
                            </button>

                            <button
                                type="button"
                                onClick={() => { setActiveView("catalog"); setShowAddItem(true); }}
                                className="flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-slate-300 bg-white px-4 py-3.5 text-left text-slate-900 shadow-xs transition hover:border-blue-500 hover:bg-slate-50 active:scale-[0.98]"
                            >
                                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-900">
                                    <Plus className="h-5 w-5" />
                                </span>
                                <div className="min-w-0">
                                    <span className="block text-sm font-black leading-tight">+ Add 1 Product</span>
                                    <span className="mt-0.5 block text-[11px] font-semibold text-slate-600">Manual product / service</span>
                                </div>
                            </button>

                            <button
                                type="button"
                                onClick={() => { setActiveView("customers"); setShowNewJob(true); }}
                                className="flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-amber-300 bg-amber-50 px-4 py-3.5 text-left text-amber-950 shadow-xs transition hover:border-amber-500 hover:bg-amber-100 active:scale-[0.98]"
                            >
                                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
                                    <Users className="h-5 w-5" />
                                </span>
                                <div className="min-w-0">
                                    <span className="block text-sm font-black leading-tight">Track Order / Pickup</span>
                                    <span className="mt-0.5 block text-[11px] font-semibold text-amber-800">WhatsApp ready alerts</span>
                                </div>
                            </button>
                        </div>
                    </div>
                </div>

                {/* ===================================================== */}
                {/* VIEW 1: HOME (5-SECOND OWNER OVERVIEW & REMINDERS)    */}
                {/* ===================================================== */}
                {activeView === "home" && (
                    <div className="space-y-6">
                        {/* Guided 3-Step Workflow Strip (Auto-hides once catalog & photos are ready) */}
                        {(state.products.length === 0 || missingPhotoCount > 0) && (
                            <div className="rounded-3xl border border-indigo-200/80 bg-gradient-to-br from-blue-50/90 via-white to-indigo-50/80 p-5 shadow-sm sm:p-6">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <p className="text-xs font-black uppercase tracking-wider text-indigo-700">
                                            Quick Start · 3 Simple Steps
                                        </p>
                                        <h3 className="mt-0.5 text-base font-black text-slate-900 sm:text-lg">
                                            {state.products.length === 0
                                                ? "Set up your billing & Instagram/Facebook catalog in 60 seconds"
                                                : `${missingPhotoCount} item${missingPhotoCount === 1 ? "" : "s"} waiting for photos — let AI map them automatically`}
                                        </h3>
                                    </div>
                                </div>

                                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                                    <button
                                        type="button"
                                        onClick={() => { setActiveView("catalog"); setShowImportModal(true); }}
                                        className={`flex items-center gap-3.5 rounded-2xl border p-4 text-left transition ${
                                            state.products.length > 0
                                                ? "border-emerald-200 bg-emerald-50/70"
                                                : "border-blue-200 bg-white hover:border-blue-400 hover:shadow-sm"
                                        }`}
                                    >
                                        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-black ${
                                            state.products.length > 0 ? "bg-emerald-600 text-white" : "bg-blue-600 text-white"
                                        }`}>
                                            {state.products.length > 0 ? <Check className="h-4 w-4" /> : "1"}
                                        </span>
                                        <div className="min-w-0">
                                            <p className="text-sm font-black text-slate-900">Import Tally / Excel</p>
                                            <p className="truncate text-xs font-medium text-slate-600">
                                                {state.products.length > 0 ? `${state.products.length} items loaded ✓` : "Upload sheet or add item"}
                                            </p>
                                        </div>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => { setActiveView("catalog"); setShowAutoMapModal(true); }}
                                        className={`flex items-center gap-3.5 rounded-2xl border p-4 text-left transition ${
                                            state.products.length > 0 && missingPhotoCount === 0
                                                ? "border-emerald-200 bg-emerald-50/70"
                                                : "border-indigo-200 bg-white hover:border-indigo-400 hover:shadow-sm"
                                        }`}
                                    >
                                        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-black ${
                                            state.products.length > 0 && missingPhotoCount === 0 ? "bg-emerald-600 text-white" : "bg-indigo-600 text-white"
                                        }`}>
                                            {state.products.length > 0 && missingPhotoCount === 0 ? <Check className="h-4 w-4" /> : "2"}
                                        </span>
                                        <div className="min-w-0">
                                            <p className="text-sm font-black text-slate-900">AI Auto-Map Photos</p>
                                            <p className="truncate text-xs font-medium text-slate-600">
                                                Drop phone photos → auto-match
                                            </p>
                                        </div>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setActiveView("catalog")}
                                        className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 text-left transition hover:border-blue-400 hover:shadow-sm"
                                    >
                                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-sm font-black text-white">
                                            3
                                        </span>
                                        <div className="min-w-0">
                                            <p className="text-sm font-black text-slate-900">Bill &amp; Publish IG+FB</p>
                                            <p className="truncate text-xs font-medium text-slate-600">
                                                1-tap GST invoice &amp; live post
                                            </p>
                                        </div>
                                    </button>
                                </div>
                            </div>
                        )}

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                            <button
                                type="button"
                                onClick={() => { setActiveView("sales"); setSalesSubTab("history"); setSalesFilter("all"); }}
                                className="dashboard-card p-6 text-left transition hover:border-blue-300 hover:shadow-md"
                            >
                                <p className="text-sm font-bold text-slate-600">Total Sales (Excl. GST)</p>
                                <p className="mt-2 text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">{formatINR(kpis.sales)}</p>
                                <p className="mt-2 text-sm font-semibold text-slate-600">{state.invoices.length} bills &amp; quotes →</p>
                            </button>
                            <div className="rounded-3xl border border-emerald-200 bg-emerald-50/80 p-6">
                                <p className="text-sm font-bold text-emerald-800">Your Net Profit</p>
                                <p className="mt-2 text-3xl font-black tracking-tight text-emerald-950 sm:text-4xl">
                                    {showProfit ? formatINR(kpis.profit) : "••••••"}
                                </p>
                                <p className="mt-2 text-sm font-medium text-emerald-800">Tap eye icon above to hide/show</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => { setActiveView("sales"); setSalesSubTab("history"); setSalesFilter("overdue"); }}
                                className="dashboard-card p-6 text-left transition hover:border-amber-300 hover:shadow-md"
                            >
                                <p className="text-sm font-bold text-slate-600">Pending Receivable</p>
                                <p className="mt-2 text-3xl font-black tracking-tight text-amber-700 sm:text-4xl">{formatINR(kpis.receivable)}</p>
                                <p className="mt-2 text-sm font-semibold text-slate-600">{overdueDocs.length} overdue bill(s) →</p>
                            </button>
                        </div>

                        {/* Quick Actions */}
                        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                            <button
                                type="button"
                                onClick={() => { setActiveView("sales"); setSalesSubTab("builder"); }}
                                className="dashboard-card flex flex-col items-start gap-2.5 p-5 text-left transition hover:border-blue-400 hover:shadow-md"
                            >
                                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                                    <Receipt className="h-6 w-6" />
                                </span>
                                <div>
                                    <span className="block text-base font-extrabold text-slate-900">New Bill / Quote</span>
                                    <span className="mt-0.5 block text-xs font-medium text-slate-500">Tax invoice, quote &amp; GST</span>
                                </div>
                            </button>
                            <button
                                type="button"
                                onClick={() => { setActiveView("catalog"); setShowAutoMapModal(true); }}
                                className="dashboard-card flex flex-col items-start gap-2.5 p-5 text-left transition hover:border-indigo-400 hover:shadow-md"
                            >
                                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                                    <Sparkles className="h-6 w-6" />
                                </span>
                                <div>
                                    <span className="block text-base font-extrabold text-slate-900">AI Map Photos</span>
                                    <span className="mt-0.5 block text-xs font-medium text-slate-500">Match phone pics to sheet</span>
                                </div>
                            </button>
                            <button
                                type="button"
                                onClick={() => { setActiveView("catalog"); setShowImportModal(true); }}
                                className="dashboard-card flex flex-col items-start gap-2.5 p-5 text-left transition hover:border-amber-400 hover:shadow-md"
                            >
                                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
                                    <Upload className="h-6 w-6" />
                                </span>
                                <div>
                                    <span className="block text-base font-extrabold text-slate-900">Import Sheet</span>
                                    <span className="mt-0.5 block text-xs font-medium text-slate-500">Tally XML, Excel or CSV</span>
                                </div>
                            </button>
                            <button
                                type="button"
                                onClick={() => { setActiveView("catalog"); setShowAddItem(true); }}
                                className="dashboard-card flex flex-col items-start gap-2.5 p-5 text-left transition hover:border-blue-400 hover:shadow-md"
                            >
                                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-50 text-sky-600">
                                    <Plus className="h-6 w-6" />
                                </span>
                                <div>
                                    <span className="block text-base font-extrabold text-slate-900">Add Item</span>
                                    <span className="mt-0.5 block text-xs font-medium text-slate-500">Product or service entry</span>
                                </div>
                            </button>
                            <button
                                type="button"
                                onClick={() => { setActiveView("customers"); setShowNewJob(true); }}
                                className="dashboard-card col-span-2 flex flex-col items-start gap-2.5 p-5 text-left transition hover:border-emerald-400 hover:shadow-md sm:col-span-1"
                            >
                                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                                    <Users className="h-6 w-6" />
                                </span>
                                <div>
                                    <span className="block text-base font-extrabold text-slate-900">Track Order / Job</span>
                                    <span className="mt-0.5 block text-xs font-medium text-slate-500">Pickup &amp; WhatsApp alerts</span>
                                </div>
                            </button>
                        </div>

                        {/* Needs Attention Today (Overdue Bills, Uncollected Items, Open Quotes) */}
                        <div className="dashboard-card p-6">
                            <div className="flex items-center gap-2.5">
                                <BellRing className="h-5 w-5 text-amber-600" />
                                <h3 className="text-lg font-black text-slate-900">Needs Attention Today</h3>
                            </div>

                            {overdueDocs.length === 0 && uncollectedJobs.length === 0 && pendingQuotes.length === 0 ? (
                                <p className="mt-3 text-sm font-medium text-slate-600">All caught up! No overdue bills or uncollected items right now.</p>
                            ) : (
                                <div className="mt-4 space-y-3">
                                    {overdueDocs.map((inv) => {
                                        const { daysOverdue } = isInvoiceOverdue(inv);
                                        return (
                                            <div key={inv.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50/70 p-4 sm:p-5">
                                                <div>
                                                    <span className="rounded-full bg-rose-600 px-2.5 py-1 text-xs font-extrabold text-white">
                                                        Overdue {daysOverdue}d
                                                    </span>
                                                    <p className="mt-2 text-base font-extrabold text-slate-900">
                                                        {inv.customerName} · {inv.invoiceNumber}
                                                    </p>
                                                    <p className="mt-0.5 text-sm font-medium text-slate-700">
                                                        Balance Due: <strong className="text-slate-900">{formatINR(inv.balanceDue)}</strong> (Due {inv.dueDate})
                                                    </p>
                                                </div>
                                                <div className="flex gap-2.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => sendOverdueBillReminder(inv)}
                                                        className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-rose-700"
                                                    >
                                                        <MessageCircle className="h-4 w-4" /> Remind
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => markInvoicePaid(inv.id)}
                                                        className="rounded-xl border border-emerald-200 bg-white px-4 py-2.5 text-sm font-extrabold text-emerald-700 hover:bg-emerald-50"
                                                    >
                                                        Mark Paid
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}

                                    {uncollectedJobs.map((job) => {
                                        const days = getUncollectedDays(job);
                                        return (
                                            <div key={job.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 sm:p-5">
                                                <div>
                                                    <span className="rounded-full bg-amber-600 px-2.5 py-1 text-xs font-extrabold text-white">
                                                        Not Collected · {days}d
                                                    </span>
                                                    <p className="mt-2 text-base font-extrabold text-slate-900">
                                                        {job.customerName} · {job.jobNumber}
                                                    </p>
                                                    <p className="mt-0.5 text-sm font-medium text-slate-700">{job.itemTitle}</p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => sendJobReminder(job, "uncollected")}
                                                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-amber-700"
                                                >
                                                    <MessageCircle className="h-4 w-4" /> Send Reminder
                                                </button>
                                            </div>
                                        );
                                    })}

                                    {pendingQuotes.slice(0, 3).map((q) => (
                                        <div key={q.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200/80 bg-blue-50/60 p-4 sm:p-5">
                                            <div>
                                                <span className="rounded-full bg-blue-600 px-2.5 py-1 text-xs font-extrabold text-white">
                                                    {getDocTypeConfig(q.docType).shortLabel}
                                                </span>
                                                <p className="mt-2 text-base font-extrabold text-slate-900">
                                                    {q.customerName} · {q.invoiceNumber}
                                                </p>
                                                <p className="mt-0.5 text-sm font-medium text-slate-700">Amount: <strong className="text-slate-900">{formatINR(q.grandTotal)}</strong></p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => convertDocToTaxInvoice(q)}
                                                className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-blue-700"
                                            >
                                                Convert to Invoice →
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* ===================================================== */}
                {/* VIEW 2: UNIVERSAL CATALOG (100% SHARED WITH ORVA!)    */}
                {/* ===================================================== */}
                {activeView === "catalog" && (
                    <div className="space-y-4">
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                            <div className="flex flex-wrap gap-2">
                                <button
                                    type="button"
                                    onClick={() => setShowImportModal(true)}
                                    className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-blue-600 px-4 py-3 text-xs font-extrabold text-white shadow-md shadow-blue-600/20 hover:bg-blue-700 sm:flex-none sm:text-sm"
                                >
                                    <Upload className="h-4 w-4" /> Upload Excel / CSV Sheet
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowAutoMapModal(true)}
                                    className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-4 py-3 text-xs font-extrabold text-white shadow-md shadow-indigo-600/20 hover:bg-indigo-700 sm:flex-none sm:text-sm"
                                >
                                    <Camera className="h-4 w-4" /> Upload Photos (AI Match)
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowAddItem(true)}
                                    className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-2xl border-2 border-slate-300 bg-white px-4 py-3 text-xs font-extrabold text-slate-900 shadow-xs hover:border-blue-500 sm:flex-none sm:text-sm"
                                >
                                    <Plus className="h-4 w-4" /> Add 1 Item
                                </button>
                                <button
                                    type="button"
                                    onClick={() => fetchUniversalCatalog({ showToast: true })}
                                    disabled={loadingCatalog}
                                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:bg-slate-50 disabled:opacity-50"
                                    title="Refresh universal ORVA catalog"
                                >
                                    <RefreshCw className={`h-4 w-4 ${loadingCatalog ? "animate-spin text-blue-600" : ""}`} />
                                </button>
                            </div>

                            <div className="relative flex-1">
                                <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                                <input
                                    value={search}
                                    onChange={(e) => { setSearch(e.target.value); setCatalogLimit(PAGE_SIZE); }}
                                    placeholder="Search item name, SKU or category..."
                                    className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm font-medium text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none"
                                />
                            </div>
                        </div>

                        {/* 1-Tap Category & Missing-Photo Filter Chips */}
                        {state.products.length > 0 && (
                            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                                <button
                                    type="button"
                                    onClick={() => { setCatalogCategory("all"); setCatalogLimit(PAGE_SIZE); }}
                                    className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
                                        catalogCategory === "all"
                                            ? "bg-slate-900 text-white"
                                            : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                                    }`}
                                >
                                    All ({state.products.length})
                                </button>
                                {missingPhotoCount > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => { setCatalogCategory("__no_photo__"); setCatalogLimit(PAGE_SIZE); }}
                                        className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
                                            catalogCategory === "__no_photo__"
                                                ? "bg-amber-600 text-white"
                                                : "border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                                        }`}
                                    >
                                        Needs Photo ({missingPhotoCount})
                                    </button>
                                )}
                                {catalogCategories.map((cat) => (
                                    <button
                                        key={cat}
                                        type="button"
                                        onClick={() => { setCatalogCategory(cat); setCatalogLimit(PAGE_SIZE); }}
                                        className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                                            catalogCategory === cat
                                                ? "bg-blue-600 text-white"
                                                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                                        }`}
                                    >
                                        {cat}
                                    </button>
                                ))}
                            </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-100 bg-blue-50/70 px-5 py-3 text-sm text-slate-700">
                            <span>
                                <strong className="text-slate-900">Universal ORVA Catalog ({state.products.length} items)</strong> — Every item added or imported here is automatically live in Products, Reel Studio, Carousel Studio &amp; Story Studio.
                            </span>
                            <div className="flex items-center gap-3">
                                {state.products.some((p) => !p.imageUrl) && (
                                    <button
                                        type="button"
                                        onClick={() => setShowAutoMapModal(true)}
                                        className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-indigo-600 px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-indigo-700"
                                    >
                                        <Sparkles className="h-3.5 w-3.5" />
                                        Auto-Map {state.products.filter((p) => !p.imageUrl).length} Missing Photo(s)
                                    </button>
                                )}
                                <Link href="/dashboard/products" className="inline-flex shrink-0 items-center gap-1 font-extrabold text-blue-700 hover:underline">
                                    Open Products <ExternalLink className="h-3.5 w-3.5" />
                                </Link>
                            </div>
                        </div>

                        {syncingCatalog && (
                            <p className="inline-flex items-center gap-2 text-xs font-semibold text-blue-600">
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                Saving items to your universal ORVA catalog...
                            </p>
                        )}

                        {!loadingCatalog && filteredCatalog.length === 0 ? (
                            <div className="dashboard-card p-8 text-center">
                                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-3xl bg-blue-50 text-blue-600">
                                    <Package className="h-7 w-7" />
                                </div>
                                <h3 className="mt-4 text-base font-black text-slate-900">
                                    {search ? "No matching items found" : "Your Universal Catalog is Empty"}
                                </h3>
                                <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                                    {search
                                        ? "Try a different search keyword or clear the search box."
                                        : "Import your Tally XML / Excel CSV list, add an item here, or upload photos in Add Products — everything stays in sync across billing and Instagram/Facebook marketing."}
                                </p>
                                {!search && (
                                    <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                                        <button
                                            type="button"
                                            onClick={() => setShowImportModal(true)}
                                            className="btn-liquid rounded-2xl px-5 py-2.5 text-xs font-extrabold"
                                        >
                                            <Upload className="h-4 w-4" /> Import Tally / Excel CSV
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setShowAddItem(true)}
                                            className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-extrabold text-slate-800 hover:bg-slate-50"
                                        >
                                            <Plus className="h-4 w-4" /> Add Item Manually
                                        </button>
                                        <Link
                                            href="/dashboard/products"
                                            className="inline-flex items-center gap-1.5 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-extrabold text-blue-700 hover:bg-blue-100"
                                        >
                                            <Camera className="h-4 w-4" /> Upload Photos in Products
                                        </Link>
                                    </div>
                                )}
                            </div>
                        ) : (
                        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 2xl:grid-cols-3">
                            {filteredCatalog.slice(0, catalogLimit).map((p) => {
                                const calc = calculateProductPricing(p);
                                const isEditing = editingProductId === p.id;
                                const billInfo = cartInfoForProduct(p);

                                return (
                                    <div key={p.id} className="dashboard-card p-5 transition hover:shadow-md">
                                        <div className="flex gap-4">
                                            <label
                                                className="relative h-24 w-24 shrink-0 cursor-pointer overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 sm:h-28 sm:w-28"
                                                title={p.imageUrl ? "Change product photo" : "Upload photo from phone or gallery"}
                                            >
                                                {p.imageUrl ? (
                                                    <img src={p.imageUrl} alt={p.name} className="h-full w-full object-cover" />
                                                ) : (
                                                    <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-slate-800 to-blue-900 p-2 text-center text-white">
                                                        <Camera className="h-6 w-6 text-sky-300" />
                                                        <span className="text-[11px] font-extrabold leading-tight text-sky-100">
                                                            Add Photo
                                                        </span>
                                                    </div>
                                                )}
                                                <span className="absolute bottom-1.5 right-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/80 text-white">
                                                    <ImagePlus className="h-3.5 w-3.5" />
                                                </span>
                                                <input
                                                    type="file"
                                                    accept="image/*"
                                                    className="hidden"
                                                    onChange={(e) => handlePhotoPick(e.target.files?.[0], p.id)}
                                                />
                                            </label>

                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center justify-between gap-2">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <span className="rounded-lg bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-bold text-slate-700">
                                                            {p.productId}
                                                        </span>
                                                        {!p.imageUrl && (
                                                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-extrabold text-amber-800">
                                                                <Sparkles className="h-3 w-3" /> Auto-Poster Ready
                                                            </span>
                                                        )}
                                                    </div>
                                                    {p.trackStock && (
                                                        <span className="text-xs font-semibold text-slate-500">Stock: {p.stock}</span>
                                                    )}
                                                </div>

                                                <h3 className="mt-1.5 line-clamp-2 text-base font-extrabold leading-snug text-slate-900 sm:text-lg">
                                                    {p.name}
                                                </h3>

                                                <div className="mt-2 flex flex-wrap items-baseline gap-2">
                                                    <span className="text-xl font-black text-slate-900 sm:text-2xl">
                                                        {formatINR(calc.customerPriceInclGst)}
                                                    </span>
                                                    <span className="text-sm font-semibold text-slate-600">
                                                        incl. {p.gstPct}% GST
                                                    </span>
                                                    {showProfit && (
                                                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-extrabold text-emerald-700">
                                                            +{formatINR(calc.profitPerUnit)} ({p.marginPct}%)
                                                        </span>
                                                    )}
                                                </div>
                                                {showProfit && (
                                                    <p className="mt-1 text-xs font-semibold text-slate-500">
                                                        Cost {formatINR(p.costPrice)} · Margin {p.marginPct}% · {p.category}
                                                    </p>
                                                )}
                                            </div>
                                        </div>

                                        {isEditing && (
                                            <div className="mt-3.5 space-y-3 rounded-2xl border border-blue-100 bg-blue-50/50 p-3.5">
                                                <div className="grid grid-cols-3 gap-2">
                                                    <label className="rounded-xl bg-white p-2.5 shadow-sm">
                                                        <span className="block text-[10px] font-bold uppercase text-slate-400">Cost ₹</span>
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            value={p.costPrice}
                                                            onChange={(e) => updateProduct(p.id, "costPrice", Math.max(0, Number(e.target.value)))}
                                                            className="mt-0.5 w-full text-sm font-black text-slate-900 focus:outline-none"
                                                        />
                                                    </label>
                                                    <label className="rounded-xl bg-white p-2.5 shadow-sm">
                                                        <span className="block text-[10px] font-bold uppercase text-emerald-600">Margin %</span>
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            value={p.marginPct}
                                                            onChange={(e) => updateProduct(p.id, "marginPct", Math.max(0, Number(e.target.value)))}
                                                            className="mt-0.5 w-full text-sm font-black text-emerald-700 focus:outline-none"
                                                        />
                                                    </label>
                                                    <label className="rounded-xl bg-white p-2.5 shadow-sm">
                                                        <span className="block text-[10px] font-bold uppercase text-blue-600">GST %</span>
                                                        <select
                                                            value={p.gstPct}
                                                            onChange={(e) => updateProduct(p.id, "gstPct", Number(e.target.value))}
                                                            className="mt-0.5 w-full bg-transparent text-sm font-black text-blue-700 focus:outline-none"
                                                        >
                                                            {GST_SLABS.map((s) => (
                                                                <option key={s} value={s}>{s}%</option>
                                                            ))}
                                                        </select>
                                                    </label>
                                                </div>

                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    {MARGIN_PRESETS.map((m) => (
                                                        <button
                                                            key={m}
                                                            type="button"
                                                            onClick={() => updateProduct(p.id, "marginPct", m)}
                                                            className={`rounded-full px-2.5 py-1 text-xs font-extrabold transition ${
                                                                Number(p.marginPct) === m
                                                                    ? "bg-emerald-600 text-white"
                                                                    : "bg-white text-slate-600 hover:bg-slate-100"
                                                            }`}
                                                        >
                                                            {m}%
                                                        </button>
                                                    ))}
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDeleteProduct(p)}
                                                        className="ml-auto rounded-full bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-100"
                                                        title="Delete from universal catalog"
                                                    >
                                                        Delete
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setEditingProductId(null);
                                                            patchUniversalProduct(p.orvaProductId, {
                                                                price: calc.customerPriceInclGst,
                                                                stock: p.stock,
                                                            });
                                                            notify("Price synced to universal ORVA catalog ✓");
                                                        }}
                                                        className="rounded-full bg-slate-900 px-3 py-1 text-xs font-bold text-white"
                                                    >
                                                        Done
                                                    </button>
                                                </div>
                                            </div>
                                        )}

                                        <div className="mt-4 flex items-center gap-2.5">
                                            <button
                                                type="button"
                                                onClick={() => addToBill(p)}
                                                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl py-3 text-sm font-extrabold transition ${
                                                    billInfo.hasDifferentTermsInCart
                                                        ? "bg-indigo-600 text-white hover:bg-indigo-700"
                                                        : billInfo.totalQty > 0
                                                            ? "bg-blue-50 text-blue-700 ring-1 ring-blue-300"
                                                            : "bg-slate-900 text-white hover:bg-slate-800"
                                                }`}
                                            >
                                                {billInfo.hasDifferentTermsInCart ? (
                                                    <>
                                                        <Plus className="h-4 w-4" /> Add Entry #{billInfo.variantCount + 1}
                                                    </>
                                                ) : billInfo.totalQty > 0 ? (
                                                    <>
                                                        <Check className="h-4 w-4" /> In Bill ({billInfo.totalQty})
                                                    </>
                                                ) : (
                                                    <>
                                                        <Plus className="h-4 w-4" /> Add to Bill
                                                    </>
                                                )}
                                            </button>

                                            <button
                                                type="button"
                                                onClick={() => openPublishModal(p)}
                                                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-blue-600 py-3 text-sm font-extrabold text-white transition hover:bg-blue-700"
                                            >
                                                <Share2 className="h-4 w-4" /> Post IG &amp; FB
                                            </button>

                                            <button
                                                type="button"
                                                onClick={() => setEditingProductId(isEditing ? null : p.id)}
                                                className={`inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-2xl border px-3.5 text-sm font-extrabold transition ${
                                                    isEditing
                                                        ? "border-blue-500 bg-blue-50 text-blue-700"
                                                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                                                }`}
                                                title="Edit Cost, Margin % & GST %"
                                            >
                                                <SlidersHorizontal className="h-4 w-4" />
                                                <span className="hidden sm:inline">Price</span>
                                            </button>
                                        </div>

                                        {/* Concise Direct Chat / Group Share Row (WhatsApp & Telegram) */}
                                        <div className="mt-2 grid grid-cols-2 gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => openWhatsAppShare({ ...p, price: priced.finalRate })}
                                                className="inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-emerald-200/80 bg-emerald-50/75 px-2.5 text-[11px] font-bold text-emerald-800 transition hover:bg-emerald-100"
                                                title="Share in WhatsApp chat or group"
                                            >
                                                <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                                                WhatsApp
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => openTelegramShare({ ...p, price: priced.finalRate })}
                                                className="inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-sky-200/80 bg-sky-50/75 px-2.5 text-[11px] font-bold text-sky-800 transition hover:bg-sky-100"
                                                title="Share in Telegram chat or group"
                                            >
                                                <Send className="h-3.5 w-3.5 shrink-0" />
                                                Telegram
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                        )}

                        {filteredCatalog.length > catalogLimit && (
                            <div className="text-center">
                                <button
                                    type="button"
                                    onClick={() => setCatalogLimit((n) => n + PAGE_SIZE)}
                                    className="rounded-full border border-slate-200 bg-white px-5 py-2.5 text-xs font-extrabold text-slate-700 hover:bg-slate-50"
                                >
                                    Load More ({filteredCatalog.length - catalogLimit} remaining)
                                </button>
                            </div>
                        )}
                    </div>
                )}

                {/* ===================================================== */}
                {/* VIEW 3: SALES (FOCUSED 2-MODE: CREATE vs SAVED BILLS) */}
                {/* ===================================================== */}
                {activeView === "sales" && (
                    <div className="space-y-4">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-white p-1 shadow-sm sm:inline-flex">
                                <button
                                    type="button"
                                    onClick={() => setSalesSubTab("builder")}
                                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition sm:text-sm ${
                                        salesSubTab === "builder" ? "bg-blue-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"
                                    }`}
                                >
                                    <Plus className="h-4 w-4" />
                                    Create Bill / Quote{cart.length > 0 ? ` (${cart.length})` : ""}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setSalesSubTab("history")}
                                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition sm:text-sm ${
                                        salesSubTab === "history" ? "bg-slate-900 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"
                                    }`}
                                >
                                    <Receipt className="h-4 w-4" />
                                    Saved Bills ({state.invoices.length})
                                </button>
                            </div>

                            {salesSubTab === "history" && (
                                <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-1 shadow-sm">
                                    {[
                                        { id: "all", label: `All (${state.invoices.length})` },
                                        { id: "invoices", label: "Invoices" },
                                        { id: "quotes", label: "Quotes & Proforma" },
                                        { id: "overdue", label: `Overdue (${overdueDocs.length})` },
                                    ].map((f) => (
                                        <button
                                            key={f.id}
                                            type="button"
                                            onClick={() => { setSalesFilter(f.id); setSalesLimit(PAGE_SIZE); }}
                                            className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                                                salesFilter === f.id
                                                    ? f.id === "overdue" ? "bg-rose-600 text-white" : "bg-slate-900 text-white"
                                                    : "text-slate-600 hover:bg-slate-100"
                                            }`}
                                        >
                                            {f.label}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* MODE A: FOCUSED BILL / QUOTE / PROFORMA BUILDER */}
                        {salesSubTab === "builder" && (
                            <div className="dashboard-panel border border-blue-200/80 p-4 sm:p-5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <h3 className="text-sm font-black text-slate-900">Draft {activeDocConfig.label}</h3>
                                        {cart.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => { setCart([]); setAdvancePaidInput(""); notify("Cleared draft bill"); }}
                                                className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                                            >
                                                Clear
                                            </button>
                                        )}
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                        {DOC_TYPES.map((dt) => (
                                            <button
                                                key={dt.id}
                                                type="button"
                                                onClick={() => setDocType(dt.id)}
                                                className={`rounded-full px-3 py-1 text-xs font-extrabold transition ${
                                                    docType === dt.id ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                                }`}
                                            >
                                                {dt.shortLabel}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
                                    {/* Customer + Variant-Aware Line Items */}
                                    <div className="space-y-3 lg:col-span-7">
                                        <div className="flex items-center gap-2">
                                            {!addingCustomer ? (
                                                <select
                                                    value={selectedCustomerId}
                                                    onChange={(e) => setSelectedCustomerId(e.target.value)}
                                                    className="flex-1 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-bold text-slate-900"
                                                >
                                                    {state.customers.map((c) => (
                                                        <option key={c.id} value={c.id}>
                                                            {c.name} {c.phone ? `· ${c.phone}` : ""}
                                                        </option>
                                                    ))}
                                                </select>
                                            ) : (
                                                <div className="flex flex-1 flex-wrap gap-2">
                                                    <input
                                                        placeholder="Customer Name"
                                                        value={newCustName}
                                                        onChange={(e) => setNewCustName(e.target.value)}
                                                        className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                                                    />
                                                    <input
                                                        placeholder="WhatsApp"
                                                        value={newCustPhone}
                                                        onChange={(e) => setNewCustPhone(e.target.value)}
                                                        className="w-32 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={handleSaveQuickCustomer}
                                                        className="rounded-xl bg-blue-600 px-3 py-2 text-xs font-extrabold text-white"
                                                    >
                                                        Save
                                                    </button>
                                                </div>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => setAddingCustomer((v) => !v)}
                                                className="shrink-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-blue-600"
                                            >
                                                {addingCustomer ? "Cancel" : "+ Client"}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setShowItemPicker((v) => !v)}
                                                className="shrink-0 rounded-xl bg-blue-50 px-3 py-2.5 text-xs font-extrabold text-blue-700"
                                            >
                                                + Item
                                            </button>
                                        </div>

                                        {showItemPicker && (
                                            <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-2xl border border-blue-100 bg-blue-50/40 p-2.5">
                                                {state.products.length === 0 ? (
                                                    <div className="rounded-xl bg-white p-3 text-center text-xs text-slate-500">
                                                        No catalog items yet. Add or import items in <strong>Catalog</strong> first.
                                                    </div>
                                                ) : state.products.map((p) => {
                                                    const calc = calculateProductPricing(p);
                                                    return (
                                                        <button
                                                            key={p.id}
                                                            type="button"
                                                            onClick={() => addToBill(p)}
                                                            className="flex w-full items-center justify-between rounded-xl bg-white px-3 py-2 text-left text-xs font-bold shadow-sm hover:bg-blue-50"
                                                        >
                                                            <span className="truncate pr-2 text-slate-900">{p.name}</span>
                                                            <span className="shrink-0 text-blue-700">
                                                                {formatINR(calc.customerPriceInclGst)} ({p.marginPct}% · {p.gstPct}% GST)
                                                            </span>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        )}

                                        {/* Bill Line Items — Clearly Distinguishes Edited Same-Product Variants! */}
                                        <div className="space-y-2.5">
                                            {billTotals.lines.length === 0 && (
                                                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-5 text-center text-xs text-slate-500">
                                                    No items added to this bill yet. Tap <strong>+ Item</strong> above or click <strong>Add to Bill</strong> on any item in Catalog.
                                                </div>
                                            )}
                                            {billTotals.lines.map((line) => (
                                                <div
                                                    key={line.lineId}
                                                    className={`rounded-2xl border p-3.5 ${
                                                        line.belowMinMargin
                                                            ? "border-rose-300 bg-rose-50/50"
                                                            : line.isMultiVariant
                                                                ? "border-indigo-200 bg-indigo-50/40"
                                                                : "border-slate-200/80 bg-slate-50/70"
                                                    }`}
                                                >
                                                    <div className="flex items-start justify-between gap-2">
                                                        <div className="min-w-0">
                                                            <div className="flex flex-wrap items-center gap-1.5">
                                                                <p className="text-sm font-extrabold text-slate-900">{line.name}</p>
                                                                {line.isMultiVariant && (
                                                                    <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-black text-white">
                                                                        Entry #{line.variantNumber} · Separate Terms
                                                                    </span>
                                                                )}
                                                            </div>
                                                            {line.isMultiVariant && (
                                                                <p className="mt-1 text-[11px] font-bold text-indigo-800">
                                                                    {showProfit ? line.ownerVariantSummary : line.customerVariantSummary}
                                                                </p>
                                                            )}
                                                            <p className="mt-0.5 text-xs text-slate-500">
                                                                Rate {formatINR(line.effectiveUnitRate)} + <strong className="text-blue-700">{line.gstPct}% GST</strong>
                                                                {showProfit && (
                                                                    <span className="ml-2 font-bold text-emerald-700">
                                                                        · Margin {line.effectiveMarginPct}% (+{formatINR(line.profitAmount)})
                                                                    </span>
                                                                )}
                                                            </p>
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            <p className="text-base font-black text-slate-900">{formatINR(line.lineTotalInclGst)}</p>
                                                            <button
                                                                type="button"
                                                                onClick={() => removeCartLine(line.lineId)}
                                                                className="rounded-lg p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-600"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </button>
                                                        </div>
                                                    </div>

                                                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                                                        <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-1.5 py-1">
                                                            <button
                                                                type="button"
                                                                onClick={() => adjustCartQty(line.lineId, -1)}
                                                                className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-slate-700"
                                                            >
                                                                <Minus className="h-3 w-3" />
                                                            </button>
                                                            <span className="min-w-[22px] text-center text-xs font-black">{line.qty}</span>
                                                            <button
                                                                type="button"
                                                                onClick={() => adjustCartQty(line.lineId, 1)}
                                                                className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-white"
                                                            >
                                                                <Plus className="h-3 w-3" />
                                                            </button>
                                                        </div>

                                                        {showProfit && (
                                                            <label className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                                                                <span>Margin%</span>
                                                                <input
                                                                    type="number"
                                                                    min="0"
                                                                    value={line.marginPct}
                                                                    onChange={(e) => updateCartLineField(line.lineId, "marginPct", Math.max(0, Number(e.target.value)))}
                                                                    className="w-11 text-right font-black focus:outline-none"
                                                                />
                                                            </label>
                                                        )}

                                                        <label className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-bold text-blue-700">
                                                            <span>GST</span>
                                                            <select
                                                                value={line.gstPct}
                                                                onChange={(e) => updateCartLineField(line.lineId, "gstPct", Number(e.target.value))}
                                                                className="bg-transparent font-black focus:outline-none"
                                                            >
                                                                {GST_SLABS.map((s) => <option key={s} value={s}>{s}%</option>)}
                                                            </select>
                                                        </label>

                                                        <label className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600">
                                                            <span>Disc ₹</span>
                                                            <input
                                                                type="number"
                                                                min="0"
                                                                value={line.discountAmount}
                                                                onChange={(e) => updateCartLineField(line.lineId, "discountAmount", Math.max(0, Number(e.target.value)))}
                                                                className="w-14 text-right font-black text-slate-900 focus:outline-none"
                                                            />
                                                        </label>
                                                    </div>

                                                    {line.belowMinMargin && (
                                                        <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-rose-700">
                                                            <AlertTriangle className="h-3.5 w-3.5" /> Profit dropped below your minimum margin!
                                                        </p>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Right: Profit + Split GST + Payment Terms */}
                                    <div className="space-y-3 lg:col-span-5">
                                        {showProfit && (
                                            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/90 p-3.5">
                                                <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
                                                    Private Profit (Hidden from Customer)
                                                </p>
                                                <div className="mt-1 flex items-baseline justify-between">
                                                    <span className="text-xl font-black text-emerald-900">{formatINR(billTotals.totalProfit)}</span>
                                                    <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                                                        {billTotals.markupPct}% on cost
                                                    </span>
                                                </div>
                                            </div>
                                        )}

                                        <div className="rounded-2xl border border-slate-200 bg-white p-4">
                                            <div className="flex items-center justify-between">
                                                <span className="text-xs font-extrabold text-slate-900">GST Summary</span>
                                                <button
                                                    type="button"
                                                    onClick={() => setSupplyType((s) => (s === "intra_state" ? "inter_state" : "intra_state"))}
                                                    className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-700"
                                                >
                                                    {supplyType === "intra_state" ? "CGST + SGST" : "IGST"}
                                                </button>
                                            </div>

                                            <div className="mt-3 space-y-1.5 text-xs">
                                                <div className="flex justify-between text-slate-600">
                                                    <span>Subtotal</span>
                                                    <span className="font-bold text-slate-900">{formatINR(billTotals.taxableSubtotal)}</span>
                                                </div>
                                                {billTotals.gstSlabs.map((slab) => (
                                                    <div key={slab.gstPct} className="flex justify-between text-[11px] text-slate-500">
                                                        <span>
                                                            {supplyType === "inter_state"
                                                                ? `IGST ${slab.gstPct}%`
                                                                : `GST ${slab.gstPct}% (${slab.gstPct / 2}% + ${slab.gstPct / 2}%)`}
                                                        </span>
                                                        <span className="font-bold text-blue-700">{formatINR(slab.gstAmount)}</span>
                                                    </div>
                                                ))}
                                                <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-black text-slate-900">
                                                    <span>Grand Total</span>
                                                    <span>{formatINR(billTotals.grandTotal)}</span>
                                                </div>
                                            </div>

                                            <div className="mt-3 space-y-2 rounded-xl bg-slate-50 p-2.5 text-xs">
                                                {docType === "estimate" || docType === "quotation" ? (
                                                    <div className="flex items-center justify-between">
                                                        <span className="font-bold text-slate-600">Valid Until</span>
                                                        <input
                                                            type="date"
                                                            value={paymentDueDate}
                                                            onChange={(e) => setPaymentDueDate(e.target.value)}
                                                            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold"
                                                        />
                                                    </div>
                                                ) : (
                                                    <>
                                                        <div className="flex items-center justify-between">
                                                            <span className="font-bold text-slate-600">Paid Now ₹</span>
                                                            <input
                                                                type="number"
                                                                min="0"
                                                                placeholder={String(billTotals.grandTotal)}
                                                                value={advancePaidInput}
                                                                onChange={(e) => setAdvancePaidInput(e.target.value)}
                                                                className="w-24 rounded-lg border border-slate-200 bg-white px-2 py-1 text-right text-xs font-black"
                                                            />
                                                        </div>
                                                        {effectiveBalance > 0 && (
                                                            <div className="flex items-center justify-between">
                                                                <span className="font-bold text-amber-700">Due ({formatINR(effectiveBalance)})</span>
                                                                <input
                                                                    type="date"
                                                                    value={paymentDueDate}
                                                                    onChange={(e) => setPaymentDueDate(e.target.value)}
                                                                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold"
                                                                />
                                                            </div>
                                                        )}
                                                    </>
                                                )}
                                            </div>

                                            <button
                                                type="button"
                                                onClick={handleGenerateDocument}
                                                className="btn-liquid mt-4 w-full justify-center rounded-2xl py-3 text-sm font-black"
                                            >
                                                <CheckCircle2 className="h-4 w-4" /> Create {activeDocConfig.label}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* MODE B: CLEAN SAVED INVOICES, QUOTES & OVERDUE LIST */}
                        {salesSubTab === "history" && (
                        <>
                        <div className="dashboard-card divide-y divide-slate-100">
                            {filteredSales.length === 0 ? (
                                <div className="p-8 text-center text-xs text-slate-500">
                                    No {salesFilter === "overdue" ? "overdue bills" : "saved bills or quotes"} in this tab.
                                </div>
                            ) : filteredSales.slice(0, salesLimit).map((inv) => {
                                const cfg = getDocTypeConfig(inv.docType);
                                const { overdue, daysOverdue } = isInvoiceOverdue(inv);
                                const isConvertible = inv.docType && inv.docType !== "tax_invoice";
                                return (
                                    <div key={inv.id} className="p-5">
                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                            <button type="button" onClick={() => setCreatedDocModal(inv)} className="text-left hover:text-blue-700">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="rounded-lg bg-slate-100 px-2.5 py-0.5 text-xs font-extrabold text-slate-700">
                                                        {cfg.shortLabel}
                                                    </span>
                                                    <span className="font-mono text-sm font-black text-slate-900">{inv.invoiceNumber}</span>
                                                    {overdue && (
                                                        <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-black text-rose-700">
                                                            Overdue {daysOverdue}d
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="mt-1.5 text-base font-extrabold text-slate-900">{inv.customerName}</p>
                                                <p className="mt-0.5 text-sm font-medium text-slate-600">
                                                    {inv.date} · {inv.lines?.length || 0} line(s)
                                                    {Number(inv.balanceDue || 0) > 0 && !isConvertible ? ` · Balance ${formatINR(inv.balanceDue)}` : !isConvertible ? " · Paid ✓" : ""}
                                                </p>
                                            </button>

                                            <div className="text-right">
                                                <p className="text-xl font-black text-slate-900">{formatINR(inv.grandTotal)}</p>
                                                {showProfit && (
                                                    <p className="text-sm font-bold text-emerald-700">Profit +{formatINR(inv.totalProfit)}</p>
                                                )}
                                            </div>
                                        </div>

                                        <div className="mt-3.5 flex flex-wrap gap-2.5">
                                            <button
                                                type="button"
                                                onClick={() => setCreatedDocModal(inv)}
                                                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"
                                            >
                                                Open / Print
                                            </button>
                                            <a
                                                href={buildWhatsAppLink(inv.customerPhone, buildInvoiceWhatsAppText(inv, state.profile))}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-extrabold text-emerald-800 hover:bg-emerald-100"
                                            >
                                                <MessageCircle className="h-4 w-4" /> WhatsApp
                                            </a>
                                            <button
                                                type="button"
                                                onClick={() => duplicateInvoiceToCart(inv)}
                                                className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-100"
                                            >
                                                Re-bill
                                            </button>
                                            {overdue && (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={() => sendOverdueBillReminder(inv)}
                                                        className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-sm font-extrabold text-white hover:bg-rose-700"
                                                    >
                                                        <BellRing className="h-4 w-4" /> Overdue Reminder
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => markInvoicePaid(inv.id)}
                                                        className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-extrabold text-emerald-800"
                                                    >
                                                        Mark Paid
                                                    </button>
                                                </>
                                            )}
                                            {isConvertible && (
                                                <button
                                                    type="button"
                                                    onClick={() => convertDocToTaxInvoice(inv)}
                                                    className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-extrabold text-white hover:bg-blue-700"
                                                >
                                                    Convert to Tax Invoice →
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        {filteredSales.length > salesLimit && (
                            <div className="text-center">
                                <button
                                    type="button"
                                    onClick={() => setSalesLimit((n) => n + PAGE_SIZE)}
                                    className="rounded-full border border-slate-200 bg-white px-5 py-2.5 text-xs font-extrabold text-slate-700"
                                >
                                    Load More ({filteredSales.length - salesLimit} remaining)
                                </button>
                            </div>
                        )}
                        </>
                        )}
                    </div>
                )}

                {/* ===================================================== */}
                {/* VIEW 4: CUSTOMERS (UNIVERSAL TRACKER & FOLLOW-UPS)    */}
                {/* ===================================================== */}
                {activeView === "customers" && (
                    <div className="space-y-4">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex flex-1 flex-wrap gap-2">
                                <button
                                    type="button"
                                    onClick={() => setShowNewJob(true)}
                                    className="btn-liquid justify-center rounded-2xl px-5 py-3 text-sm font-extrabold"
                                >
                                    <Plus className="h-4 w-4" /> New Order / Service Job
                                </button>
                                <div className="relative min-w-[180px] flex-1">
                                    <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                                    <input
                                        value={jobSearch}
                                        onChange={(e) => setJobSearch(e.target.value)}
                                        placeholder="Search customer, phone or job..."
                                        className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm font-medium text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none"
                                    />
                                </div>
                            </div>

                            <div className="flex gap-1.5 rounded-2xl border border-slate-200 bg-white p-1 shadow-sm">
                                {[
                                    { id: "active", label: "Active" },
                                    { id: "ready_pickup", label: `Ready (${readyJobsCount})` },
                                    { id: "delivered", label: "Completed" },
                                ].map((f) => (
                                    <button
                                        key={f.id}
                                        type="button"
                                        onClick={() => setJobFilter(f.id)}
                                        className={`flex-1 rounded-xl px-3.5 py-2 text-xs font-extrabold transition sm:flex-none ${
                                            jobFilter === f.id ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
                                        }`}
                                    >
                                        {f.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 2xl:grid-cols-3">
                            {filteredJobs.map((job) => {
                                const step = stageIdx(job.stage);
                                const balance = Math.max(0, Number(job.estimatedAmount || 0) - Number(job.advancePaid || 0));
                                const uncollectedDays = getUncollectedDays(job);
                                const currentStageObj = UNIVERSAL_STAGES[step] || UNIVERSAL_STAGES[0];
                                const nextStageObj = UNIVERSAL_STAGES[step + 1] || null;

                                return (
                                    <div key={job.id} className={`dashboard-card p-6 ${uncollectedDays >= uncollectedThreshold ? "ring-1 ring-amber-300" : ""}`}>
                                        <div className="flex items-start justify-between gap-3">
                                            <div>
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="rounded-lg bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-extrabold text-slate-700">
                                                        {job.jobNumber}
                                                    </span>
                                                    <span className="text-sm font-bold text-blue-600">{job.jobType}</span>
                                                    {uncollectedDays >= uncollectedThreshold && (
                                                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-black text-amber-800">
                                                            <Clock className="h-3.5 w-3.5" /> Not Collected · {uncollectedDays}d
                                                        </span>
                                                    )}
                                                </div>
                                                <h3 className="mt-2 text-lg font-black text-slate-900">
                                                    {job.customerName}
                                                    {job.customerPhone && (
                                                        <a
                                                            href={buildWhatsAppLink(job.customerPhone, `Hi ${job.customerName}, update regarding ${job.jobNumber} (${job.itemTitle}) from ${state.profile.showroomName}.`)}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="ml-2 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
                                                        >
                                                            <MessageCircle className="h-3.5 w-3.5" /> {job.customerPhone}
                                                        </a>
                                                    )}
                                                </h3>
                                                <p className="mt-0.5 text-sm font-medium text-slate-700 sm:text-base">{job.itemTitle}</p>
                                            </div>
                                            <div className="text-right">
                                                <p className="text-xs font-semibold text-slate-500">Balance</p>
                                                <p className={`text-lg font-black ${balance > 0 ? "text-amber-700" : "text-emerald-700"}`}>
                                                    {balance > 0 ? formatINR(balance) : "Paid ✓"}
                                                </p>
                                                {balance > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => markJobPaid(job.id)}
                                                        className="mt-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-extrabold text-emerald-700 hover:bg-emerald-100"
                                                    >
                                                        Mark Paid
                                                    </button>
                                                )}
                                            </div>
                                        </div>

                                        <div className="mt-4 grid grid-cols-4 gap-2">
                                            {UNIVERSAL_STAGES.map((st, idx) => (
                                                <div key={st.id} className="space-y-1.5">
                                                    <div className={`h-2 rounded-full ${idx <= step ? "bg-emerald-500" : "bg-slate-200"}`} />
                                                    <p className={`truncate text-xs font-bold ${idx === step ? "text-slate-900" : "text-slate-500"}`}>
                                                        {st.shortLabel}
                                                    </p>
                                                </div>
                                            ))}
                                        </div>

                                        <div className="mt-5 flex flex-wrap gap-2.5">
                                            {job.stage === "ready_pickup" ? (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={() => sendJobReminder(job, uncollectedDays >= uncollectedThreshold ? "uncollected" : "auto")}
                                                        className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl py-3 text-sm font-extrabold text-white ${
                                                            uncollectedDays >= uncollectedThreshold ? "bg-amber-600 hover:bg-amber-700" : "bg-emerald-600 hover:bg-emerald-700"
                                                        }`}
                                                    >
                                                        <MessageCircle className="h-4 w-4" />
                                                        {uncollectedDays >= uncollectedThreshold ? "Remind Uncollected" : "Send Ready Alert"}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => advanceJobStage(job, "delivered")}
                                                        className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-extrabold text-slate-700 hover:bg-slate-50"
                                                    >
                                                        Mark Done
                                                    </button>
                                                </>
                                            ) : nextStageObj ? (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={() => advanceJobStage(job, nextStageObj.id)}
                                                        className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl py-3 text-sm font-extrabold text-white ${
                                                            nextStageObj.id === "ready_pickup" ? "bg-emerald-600 hover:bg-emerald-700" : "bg-slate-900 hover:bg-slate-800"
                                                        }`}
                                                    >
                                                        {nextStageObj.id === "ready_pickup" && <MessageCircle className="h-4 w-4" />}
                                                        {currentStageObj.nextBtn}
                                                    </button>
                                                    {balance > 0 && (
                                                        <button
                                                            type="button"
                                                            onClick={() => sendJobReminder(job, "payment")}
                                                            className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-extrabold text-amber-800"
                                                        >
                                                            Remind Balance
                                                        </button>
                                                    )}
                                                </>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() => sendJobReminder(job, "auto")}
                                                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white py-3 text-sm font-extrabold text-slate-700"
                                                >
                                                    <MessageCircle className="h-4 w-4 text-emerald-600" /> Send Follow-Up
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        <div className="dashboard-card overflow-hidden">
                            <button
                                type="button"
                                onClick={() => setShowMessageLog((v) => !v)}
                                className="flex w-full items-center justify-between px-5 py-3.5 text-left text-xs font-extrabold text-slate-700 hover:bg-slate-50"
                            >
                                <span>Automated WhatsApp Messages ({state.messages.length})</span>
                                {showMessageLog ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                            </button>
                            {showMessageLog && (
                                <div className="divide-y divide-slate-100 border-t border-slate-100 px-5 pb-4">
                                    {state.messages.slice(0, 8).map((msg) => (
                                        <div key={msg.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                                            <div>
                                                <p className="text-xs font-extrabold text-slate-900">
                                                    {msg.customerName} · <span className="text-blue-600">{msg.trigger}</span>
                                                </p>
                                                <p className="line-clamp-1 text-xs text-slate-500">{msg.body}</p>
                                            </div>
                                            <a
                                                href={buildWhatsAppLink(msg.customerPhone, msg.body)}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white"
                                            >
                                                <Send className="h-3 w-3" /> Send
                                            </a>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* ===================================================== */}
            {/* MODAL: ADD UNIVERSAL ITEM (PRODUCT OR SERVICE)        */}
            {/* ===================================================== */}
            {showAddItem && (
                <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-3 backdrop-blur-sm sm:items-center">
                    <form onSubmit={handleCreateItem} className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl">
                        <div className="flex items-center justify-between">
                            <h3 className="text-base font-black text-slate-900">Add Item or Service</h3>
                            <button type="button" onClick={() => setShowAddItem(false)} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <div className="mt-4 space-y-3">
                            <input
                                required
                                placeholder="Item or Service Name *"
                                value={newItem.name}
                                onChange={(e) => setNewItem({ ...newItem, name: e.target.value })}
                                className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold"
                            />
                            <div className="grid grid-cols-2 gap-2.5">
                                <input
                                    placeholder="Code / SKU"
                                    value={newItem.productId}
                                    onChange={(e) => setNewItem({ ...newItem, productId: e.target.value })}
                                    className="rounded-2xl border border-slate-200 px-3.5 py-2.5 text-sm font-medium"
                                />
                                <input
                                    placeholder="Category"
                                    value={newItem.category}
                                    onChange={(e) => setNewItem({ ...newItem, category: e.target.value })}
                                    className="rounded-2xl border border-slate-200 px-3.5 py-2.5 text-sm font-medium"
                                />
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                                <label className="rounded-2xl bg-slate-50 p-2.5">
                                    <span className="block text-[10px] font-bold uppercase text-slate-500">Cost ₹</span>
                                    <input
                                        type="number"
                                        min="0"
                                        value={newItem.costPrice}
                                        onChange={(e) => setNewItem({ ...newItem, costPrice: e.target.value })}
                                        className="mt-0.5 w-full bg-transparent text-sm font-black"
                                    />
                                </label>
                                <label className="rounded-2xl bg-emerald-50 p-2.5">
                                    <span className="block text-[10px] font-bold uppercase text-emerald-700">Margin %</span>
                                    <input
                                        type="number"
                                        min="0"
                                        value={newItem.marginPct}
                                        onChange={(e) => setNewItem({ ...newItem, marginPct: e.target.value })}
                                        className="mt-0.5 w-full bg-transparent text-sm font-black text-emerald-800"
                                    />
                                </label>
                                <label className="rounded-2xl bg-blue-50 p-2.5">
                                    <span className="block text-[10px] font-bold uppercase text-blue-700">GST %</span>
                                    <select
                                        value={newItem.gstPct}
                                        onChange={(e) => setNewItem({ ...newItem, gstPct: e.target.value })}
                                        className="mt-0.5 w-full bg-transparent text-sm font-black text-blue-800"
                                    >
                                        {GST_SLABS.map((s) => <option key={s} value={s}>{s}%</option>)}
                                    </select>
                                </label>
                            </div>

                            <label className="flex items-center justify-between rounded-2xl bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-700">
                                <span>Track Stock Quantity? (Off for services/packages)</span>
                                <input
                                    type="checkbox"
                                    checked={newItem.trackStock}
                                    onChange={(e) => setNewItem({ ...newItem, trackStock: e.target.checked })}
                                    className="h-4 w-4 accent-blue-600"
                                />
                            </label>

                            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 py-3 text-xs font-bold text-slate-600 hover:bg-slate-50">
                                <ImagePlus className="h-4 w-4 text-blue-600" />
                                {newItem.imageUrl ? "Photo Selected ✓" : "Upload Photo (also available in Reel & Carousel Studio)"}
                                <input type="file" accept="image/*" className="hidden" onChange={(e) => handlePhotoPick(e.target.files?.[0], null)} />
                            </label>
                        </div>

                        <button type="submit" className="btn-liquid mt-5 w-full justify-center rounded-2xl py-3 text-sm font-black">
                            Save &amp; Sync to ORVA
                        </button>
                    </form>
                </div>
            )}

            {/* ===================================================== */}
            {/* MODAL: IMPORT TALLY XML / EXCEL CSV                   */}
            {/* ===================================================== */}
            {showImportModal && (
                <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-3 backdrop-blur-sm sm:items-center">
                    <div className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl">
                        <div className="flex items-center justify-between">
                            <h3 className="text-base font-black text-slate-900">Import from Tally, Zoho or Excel</h3>
                            <button type="button" onClick={() => setShowImportModal(false)} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
                                <X className="h-5 w-5" />
                            </button>
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                            Imported items automatically appear in both Business Pro billing and your ORVA Reel, Carousel &amp; Story Studios.
                        </p>

                        <input
                            ref={fileInputRef}
                            type="file"
                            accept=".xml,.csv,.txt"
                            className="hidden"
                            onChange={(e) => {
                                handleImportFile(e.target.files?.[0]);
                                e.target.value = "";
                            }}
                        />

                        <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="btn-liquid mt-4 w-full justify-center rounded-2xl py-3.5 text-sm font-black"
                        >
                            <Upload className="h-4 w-4" /> Choose File (XML / CSV)
                        </button>

                        <div className="mt-4 border-t border-slate-100 pt-3">
                            <p className="text-[11px] font-bold text-slate-400">Or load a sample file:</p>
                            <div className="mt-2 grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={() => handleSampleImport("tally")}
                                    className="rounded-2xl border border-slate-200 py-2.5 text-xs font-extrabold text-slate-700 hover:bg-slate-50"
                                >
                                    Sample Tally XML
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleSampleImport("service")}
                                    className="rounded-2xl border border-slate-200 py-2.5 text-xs font-extrabold text-slate-700 hover:bg-slate-50"
                                >
                                    Sample Service CSV
                                </button>
                            </div>
                        </div>

                        <div className="mt-4 rounded-2xl border border-indigo-100 bg-indigo-50/70 p-3">
                            <p className="text-xs font-extrabold text-indigo-900">Have product photos on your phone or PC?</p>
                            <p className="mt-0.5 text-[11px] text-indigo-800/80">
                                Drop all your photos (any filename) and our AI will visually scan &amp; map each photo to the right sheet item with ready titles &amp; captions.
                            </p>
                            <button
                                type="button"
                                onClick={() => {
                                    setShowImportModal(false);
                                    setShowAutoMapModal(true);
                                }}
                                className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-indigo-700"
                            >
                                <Sparkles className="h-3.5 w-3.5" /> Open AI Auto-Map Photos
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ===================================================== */}
            {/* MODAL: AI BULK PHOTO AUTO-MAPPER (ANY FILENAME!)      */}
            {/* ===================================================== */}
            {showAutoMapModal && (
                <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-3 backdrop-blur-sm sm:items-center">
                    <div className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-3xl bg-white p-5 shadow-2xl">
                        <div className="flex items-start justify-between gap-2">
                            <div>
                                <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-indigo-700">
                                    <Sparkles className="h-3 w-3" /> AI Vision Catalog Mapper
                                </div>
                                <h3 className="mt-1 text-base font-black text-slate-900 sm:text-lg">
                                    Bulk Auto-Map Photos to Products
                                </h3>
                                <p className="text-xs text-slate-500">
                                    Select multiple photos (any filename like IMG_4821 or WhatsApp Image). AI scans each photo, matches it to your sheet/catalog item, and writes title, description &amp; IG/FB captions automatically.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowAutoMapModal(false)}
                                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <input
                            ref={autoMapInputRef}
                            type="file"
                            accept="image/*"
                            multiple
                            className="hidden"
                            onChange={(e) => {
                                handleBulkAutoMapFiles(e.target.files);
                                e.target.value = "";
                            }}
                        />

                        <button
                            type="button"
                            disabled={autoMapScanning || autoMapSaving}
                            onClick={() => autoMapInputRef.current?.click()}
                            onDragOver={(e) => { e.preventDefault(); setAutoMapDragging(true); }}
                            onDragLeave={() => setAutoMapDragging(false)}
                            onDrop={(e) => {
                                e.preventDefault();
                                setAutoMapDragging(false);
                                if (!autoMapScanning && !autoMapSaving && e.dataTransfer?.files?.length) {
                                    handleBulkAutoMapFiles(e.dataTransfer.files);
                                }
                            }}
                            className={`mt-4 flex w-full flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed px-4 py-5 text-center transition disabled:opacity-60 ${
                                autoMapDragging
                                    ? "border-indigo-600 bg-indigo-100/80"
                                    : "border-indigo-300 bg-indigo-50/50 hover:bg-indigo-50"
                            }`}
                        >
                            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-sm">
                                {autoMapScanning ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
                            </div>
                            <p className="text-sm font-black text-slate-900">
                                {autoMapScanning
                                    ? `AI scanning photo ${Math.min(autoMapProgress.done + 1, autoMapProgress.total)} of ${autoMapProgress.total}...`
                                    : autoMapRows.length
                                        ? "Drop or Tap to Add More Product Photos"
                                        : "Drop Photos Here or Tap to Select Multiple"}
                            </p>
                            <p className="text-[11px] font-semibold text-slate-500">
                                Any filename works (IMG_4821, WhatsApp, Camera) · Matches against your {state.products.length} catalog item{state.products.length === 1 ? "" : "s"}
                            </p>
                        </button>

                        {autoMapRows.length > 0 && !autoMapScanning && (
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-emerald-50/90 px-3.5 py-2 text-xs font-bold text-emerald-900">
                                <span>
                                    {autoMapRows.length} photo{autoMapRows.length === 1 ? "" : "s"} scanned ·{" "}
                                    {autoMapRows.filter((r) => r.action === "map" && r.matchedProductId).length} matched to your sheet ·{" "}
                                    {autoMapRows.filter((r) => r.action === "create" || !r.matchedProductId).length} new item(s)
                                </span>
                                <span className="text-[11px] font-extrabold text-emerald-700">Titles &amp; Captions Ready ✓</span>
                            </div>
                        )}

                        {autoMapScanning && autoMapProgress.total > 0 && (
                            <div className="mt-3">
                                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                                    <div
                                        className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                                        style={{ width: `${Math.round((autoMapProgress.done / autoMapProgress.total) * 100)}%` }}
                                    />
                                </div>
                            </div>
                        )}

                        <div className="mt-4 flex-1 space-y-3 overflow-y-auto pr-0.5">
                            {autoMapRows.length === 0 ? (
                                <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-5 text-center text-xs text-slate-500">
                                    Tip: Import your Tally XML / Excel CSV list first, then select all your product photos here — OR drop photos directly and AI will create new catalog products with titles &amp; captions!
                                </div>
                            ) : (
                                autoMapRows.map((row) => (
                                    <div
                                        key={row.id}
                                        className={`rounded-2xl border p-3.5 transition ${
                                            row.include ? "border-slate-200 bg-white shadow-sm" : "border-slate-100 bg-slate-50 opacity-60"
                                        }`}
                                    >
                                        <div className="flex gap-3">
                                            <img
                                                src={row.uploadDataUrl}
                                                alt={row.filename}
                                                className="h-20 w-20 shrink-0 rounded-xl border border-slate-200 object-cover"
                                            />
                                            <div className="min-w-0 flex-1 space-y-1.5">
                                                <div className="flex flex-wrap items-center justify-between gap-1.5">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        {row.status === "scanning" ? (
                                                            <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-extrabold text-blue-700">
                                                                <Loader2 className="h-3 w-3 animate-spin" /> Scanning...
                                                            </span>
                                                        ) : row.action === "map" && row.matchedProductId ? (
                                                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                                                                row.confidence === "high"
                                                                    ? "bg-emerald-100 text-emerald-800"
                                                                    : "bg-amber-100 text-amber-800"
                                                            }`}>
                                                                {row.confidence === "high" ? "High Match ✓" : "AI Suggested Match"}
                                                            </span>
                                                        ) : (
                                                            <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-black text-indigo-800">
                                                                New Product
                                                            </span>
                                                        )}
                                                        <span className="max-w-[140px] truncate font-mono text-[10px] text-slate-400">
                                                            {row.filename}
                                                        </span>
                                                    </div>

                                                    <div className="flex items-center gap-2">
                                                        <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-bold text-slate-600">
                                                            <input
                                                                type="checkbox"
                                                                checked={row.include}
                                                                onChange={(e) => updateAutoMapRow(row.id, { include: e.target.checked })}
                                                                className="h-3.5 w-3.5 accent-indigo-600"
                                                            />
                                                            Save
                                                        </label>
                                                        <button
                                                            type="button"
                                                            onClick={() => removeAutoMapRow(row.id)}
                                                            className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                                            title="Remove photo"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </button>
                                                    </div>
                                                </div>

                                                {row.matchReason && (
                                                    <p className="text-[11px] font-medium text-slate-600">{row.matchReason}</p>
                                                )}

                                                {/* Target Product Mapping Selector */}
                                                {row.status !== "scanning" && (
                                                    <select
                                                        value={row.action === "map" && row.matchedProductId ? row.matchedProductId : "__CREATE_NEW__"}
                                                        onChange={(e) => {
                                                            const val = e.target.value;
                                                            if (val === "__CREATE_NEW__") {
                                                                updateAutoMapRow(row.id, { action: "create", matchedProductId: "" });
                                                            } else {
                                                                updateAutoMapRow(row.id, { action: "map", matchedProductId: val });
                                                            }
                                                        }}
                                                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-extrabold text-slate-900 focus:border-indigo-500 focus:outline-none"
                                                    >
                                                        <option value="__CREATE_NEW__">+ Create as Brand New Catalog Product</option>
                                                        {state.products.map((p) => (
                                                            <option key={p.id} value={p.orvaProductId || p.id}>
                                                                Map to: {p.name} ({p.productId}){p.imageUrl ? " · has photo" : " · needs photo"}
                                                            </option>
                                                        ))}
                                                    </select>
                                                )}

                                                {row.status !== "scanning" && (
                                                    <div className="space-y-1.5 pt-1">
                                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                                            <p className="truncate text-xs font-bold text-slate-800">
                                                                AI Title: <span className="text-indigo-700">{row.title || "Untitled"}</span>
                                                            </p>
                                                            <button
                                                                type="button"
                                                                onClick={() => updateAutoMapRow(row.id, { expanded: !row.expanded })}
                                                                className="text-[11px] font-extrabold text-blue-600 hover:underline"
                                                            >
                                                                {row.expanded ? "Hide Editor ▲" : "Edit Title & Caption ▼"}
                                                            </button>
                                                        </div>
                                                        {!row.expanded && row.instagramCaption && (
                                                            <p className="line-clamp-2 rounded-xl bg-slate-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-600">
                                                                {row.instagramCaption}
                                                            </p>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        {row.expanded && row.status !== "scanning" && (
                                            <div className="mt-3 space-y-2.5 border-t border-slate-100 pt-3">
                                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                                    <label className="block text-[11px] font-bold text-slate-600">
                                                        AI Product Title
                                                        <input
                                                            value={row.title}
                                                            onChange={(e) => updateAutoMapRow(row.id, { title: e.target.value })}
                                                            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-900"
                                                        />
                                                    </label>
                                                    <label className="block text-[11px] font-bold text-slate-600">
                                                        Category
                                                        <input
                                                            value={row.category}
                                                            onChange={(e) => updateAutoMapRow(row.id, { category: e.target.value })}
                                                            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-900"
                                                        />
                                                    </label>
                                                </div>

                                                {row.action === "map" && row.matchedProductId && (
                                                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-bold text-slate-600">
                                                        <input
                                                            type="checkbox"
                                                            checked={row.applyTitle}
                                                            onChange={(e) => updateAutoMapRow(row.id, { applyTitle: e.target.checked })}
                                                            className="h-3.5 w-3.5 accent-indigo-600"
                                                        />
                                                        Replace sheet product name with AI Title (unchecked keeps exact Tally/Excel name for billing)
                                                    </label>
                                                )}

                                                <label className="block text-[11px] font-bold text-slate-600">
                                                    Product Description
                                                    <textarea
                                                        rows={2}
                                                        value={row.description}
                                                        onChange={(e) => updateAutoMapRow(row.id, { description: e.target.value })}
                                                        className="mt-1 w-full resize-none rounded-xl border border-slate-200 p-2.5 text-xs text-slate-800"
                                                    />
                                                </label>

                                                <label className="block text-[11px] font-bold text-slate-600">
                                                    Ready-to-Post Instagram &amp; Facebook Caption
                                                    <textarea
                                                        rows={3}
                                                        value={row.instagramCaption}
                                                        onChange={(e) => updateAutoMapRow(row.id, {
                                                            instagramCaption: e.target.value,
                                                            facebookCaption: e.target.value,
                                                        })}
                                                        className="mt-1 w-full resize-none rounded-xl border border-slate-200 p-2.5 text-xs text-slate-800"
                                                    />
                                                </label>
                                            </div>
                                        )}
                                    </div>
                                ))
                            )}
                        </div>

                        {autoMapRows.length > 0 && (
                            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                                <button
                                    type="button"
                                    disabled={autoMapScanning || autoMapSaving}
                                    onClick={() => setAutoMapRows([])}
                                    className="rounded-2xl border border-slate-200 px-4 py-2.5 text-xs font-extrabold text-slate-600 hover:bg-slate-50"
                                >
                                    Clear List
                                </button>
                                <button
                                    type="button"
                                    disabled={autoMapScanning || autoMapSaving || !autoMapRows.some((r) => r.include && r.status !== "scanning")}
                                    onClick={handleApplyAutoMappings}
                                    className="btn-liquid flex-1 justify-center rounded-2xl py-3 text-sm font-black disabled:opacity-50 sm:flex-none sm:px-6"
                                >
                                    {autoMapSaving ? (
                                        <>
                                            <Loader2 className="h-4 w-4 animate-spin" /> Saving to Universal Catalog...
                                        </>
                                    ) : (
                                        <>
                                            <CheckCircle2 className="h-4 w-4" />
                                            Apply &amp; Save ({autoMapRows.filter((r) => r.include && r.status !== "scanning").length} Photo{autoMapRows.filter((r) => r.include && r.status !== "scanning").length === 1 ? "" : "s"})
                                        </>
                                    )}
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* ===================================================== */}
            {/* MODAL: 1-CLICK PUBLISH TO INSTAGRAM & FACEBOOK        */}
            {/* ===================================================== */}
            {publishItem && (
                <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-3 backdrop-blur-sm sm:items-center">
                    <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl">
                        <div className="flex items-center justify-between">
                            <div>
                                <h3 className="text-base font-black text-slate-900">Publish to Instagram &amp; Facebook</h3>
                                <p className="text-[11px] font-semibold text-slate-500">
                                    1-click live post to both platforms together
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => { setPublishItem(null); setPublishResult(null); }}
                                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        {/* Visual Preview: Real Photo OR Auto-Generated 1080x1080 Branded Poster */}
                        <div className="mt-3 flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-slate-50 p-3">
                            <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
                                {publishItem.imageUrl ? (
                                    <img src={publishItem.imageUrl} alt={publishItem.name} className="h-full w-full object-cover" />
                                ) : publishPosterDataUrl ? (
                                    <img src={publishPosterDataUrl} alt={`${publishItem.name} poster`} className="h-full w-full object-cover" />
                                ) : (
                                    <div className="flex h-full w-full items-center justify-center text-slate-400">
                                        <Package className="h-6 w-6" />
                                    </div>
                                )}
                            </div>
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-extrabold text-slate-900">{publishItem.name}</p>
                                <p className="text-xs font-bold text-blue-700">
                                    {formatINR(calculateProductPricing(publishItem).customerPriceInclGst)} incl. {publishItem.gstPct}% GST
                                </p>
                                {!publishItem.imageUrl ? (
                                    <p className="mt-1 text-[11px] font-semibold text-amber-700">
                                        No photo in Tally/Excel — ORVA auto-created this branded poster for you!
                                    </p>
                                ) : (
                                    <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                                        Product photo ready ✓
                                    </p>
                                )}
                                <label className="mt-1.5 inline-flex cursor-pointer items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-extrabold text-slate-700 hover:bg-slate-100">
                                    <Camera className="h-3 w-3 text-blue-600" />
                                    {publishItem.imageUrl ? "Change Photo" : "Upload Real Photo Instead"}
                                    <input
                                        type="file"
                                        accept="image/*"
                                        className="hidden"
                                        onChange={(e) => handlePhotoPick(e.target.files?.[0], publishItem.id)}
                                    />
                                </label>
                            </div>
                        </div>

                        {/* Channel Toggles — Both Instagram & Facebook Selected by Default */}
                        <div className="mt-3 grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={() => setPublishChannels((prev) => ({ ...prev, instagram: !prev.instagram }))}
                                className={`flex items-center justify-between rounded-2xl border px-3 py-2.5 text-left transition ${
                                    publishChannels.instagram
                                        ? "border-blue-500 bg-blue-50/80 text-slate-900"
                                        : "border-slate-200 bg-white text-slate-500"
                                }`}
                            >
                                <div className="min-w-0">
                                    <p className="text-xs font-extrabold">Instagram</p>
                                    <p className="truncate text-[10px] font-semibold text-slate-500">
                                        {connections.instagram ? (connections.instagramName || "Connected ✓") : "Not connected"}
                                    </p>
                                </div>
                                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white ${publishChannels.instagram ? "bg-blue-600" : "bg-slate-200"}`}>
                                    <Check className="h-3 w-3" />
                                </span>
                            </button>

                            <button
                                type="button"
                                onClick={() => setPublishChannels((prev) => ({ ...prev, facebook: !prev.facebook }))}
                                className={`flex items-center justify-between rounded-2xl border px-3 py-2.5 text-left transition ${
                                    publishChannels.facebook
                                        ? "border-blue-500 bg-blue-50/80 text-slate-900"
                                        : "border-slate-200 bg-white text-slate-500"
                                }`}
                            >
                                <div className="min-w-0">
                                    <p className="text-xs font-extrabold">Facebook Page</p>
                                    <p className="truncate text-[10px] font-semibold text-slate-500">
                                        {connections.facebook ? (connections.facebookName || "Connected ✓") : "Not connected"}
                                    </p>
                                </div>
                                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white ${publishChannels.facebook ? "bg-blue-600" : "bg-slate-200"}`}>
                                    <Check className="h-3 w-3" />
                                </span>
                            </button>
                        </div>

                        {(!connections.instagram || !connections.facebook) && (
                            <div className="mt-2 flex items-center justify-between rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">
                                <span>Connect Instagram &amp; Facebook once to enable 1-click posting.</span>
                                <Link href="/dashboard/connections" className="ml-2 shrink-0 font-extrabold text-blue-700 underline">
                                    Connect →
                                </Link>
                            </div>
                        )}

                        {/* Editable Ready-to-Post Caption */}
                        <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50 p-3">
                            <div className="flex items-center justify-between">
                                <span className="text-[11px] font-extrabold text-slate-500">Ready-to-Post Caption</span>
                                <button
                                    type="button"
                                    onClick={() => copyText(publishCaption)}
                                    className="inline-flex items-center gap-1 text-xs font-bold text-blue-600"
                                >
                                    <Copy className="h-3.5 w-3.5" /> Copy
                                </button>
                            </div>
                            <textarea
                                rows={4}
                                value={publishCaption}
                                onChange={(e) => setPublishCaption(e.target.value)}
                                className="mt-1.5 w-full resize-none rounded-xl border border-slate-200 bg-white p-2.5 font-sans text-xs leading-relaxed text-slate-800 focus:border-blue-500 focus:outline-none"
                            />
                        </div>

                        {/* Live Per-Channel Publish Feedback */}
                        {publishResult && (
                            <div className={`mt-3 space-y-1.5 rounded-2xl border p-3 text-xs ${
                                publishResult.ok ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-rose-200 bg-rose-50 text-rose-900"
                            }`}>
                                <p className="font-extrabold">{publishResult.message}</p>
                                {publishResult.results?.instagram && (
                                    <p className="text-[11px]">
                                        <strong>Instagram:</strong> {publishResult.results.instagram.ok ? "Published ✓" : publishResult.results.instagram.message}
                                    </p>
                                )}
                                {publishResult.results?.facebook && (
                                    <p className="text-[11px]">
                                        <strong>Facebook Page:</strong> {publishResult.results.facebook.ok ? "Published ✓" : publishResult.results.facebook.message}
                                    </p>
                                )}
                            </div>
                        )}

                        {/* Single Primary 1-Click Publish Button */}
                        <button
                            type="button"
                            disabled={publishingSocial || (!publishChannels.instagram && !publishChannels.facebook)}
                            onClick={handlePublishToSocial}
                            className="btn-liquid mt-4 w-full justify-center rounded-2xl py-3.5 text-sm font-black disabled:opacity-50"
                        >
                            {publishingSocial ? (
                                <>
                                    <Loader2 className="h-4 w-4 animate-spin" /> Publishing...
                                </>
                            ) : (
                                <>
                                    <Send className="h-4 w-4" />
                                    {publishChannels.instagram && publishChannels.facebook
                                        ? "Publish to Instagram & Facebook Now"
                                        : publishChannels.instagram
                                            ? "Publish to Instagram Now"
                                            : "Publish to Facebook Page Now"}
                                </>
                            )}
                        </button>

                        {/* Optional Studios */}
                        <div className="mt-3 border-t border-slate-100 pt-3">
                            <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                Or open in creative studios (item already synced)
                            </p>
                            <div className="grid grid-cols-2 gap-2">
                                <Link href="/dashboard/reel-studio" className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2 text-xs font-extrabold text-slate-800 hover:bg-slate-50">
                                    <Film className="h-3.5 w-3.5 text-blue-600" /> Reel Studio
                                </Link>
                                <Link href="/dashboard/carousel-studio" className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2 text-xs font-extrabold text-slate-800 hover:bg-slate-50">
                                    <Layers className="h-3.5 w-3.5 text-indigo-600" /> Carousel Studio
                                </Link>
                                <Link href="/dashboard/story-studio" className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2 text-xs font-extrabold text-slate-800 hover:bg-slate-50">
                                    <Smartphone className="h-3.5 w-3.5 text-emerald-600" /> Story Studio
                                </Link>
                                <Link href="/dashboard?view=growth-autopilot" className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2 text-xs font-extrabold text-slate-800 hover:bg-slate-50">
                                    <ArrowRight className="h-3.5 w-3.5 text-blue-600" /> Schedule Post
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ===================================================== */}
            {/* MODAL: PRINTABLE DOCUMENT (CLEAR VARIANT ENTRIES!)    */}
            {/* ===================================================== */}
            {createdDocModal && (
                <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-3 backdrop-blur-sm sm:items-center">
                    <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl">
                        <div className="flex items-center justify-between print:hidden">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-800">
                                <CheckCircle2 className="h-3.5 w-3.5" /> {getDocTypeConfig(createdDocModal.docType).label} Ready
                            </span>
                            <button type="button" onClick={() => setCreatedDocModal(null)} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <div id="orva-pro-invoice-print" className="mt-3 rounded-2xl border border-slate-200 p-4">
                            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                                <div>
                                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-blue-600">
                                        {getDocTypeConfig(createdDocModal.docType).heading}
                                    </p>
                                    <h4 className="text-base font-black text-slate-900">{state.profile.showroomName}</h4>
                                    <p className="text-[11px] text-slate-500">GSTIN: {state.profile.gstin}</p>
                                </div>
                                <div className="text-right">
                                    <p className="font-mono text-xs font-black">{createdDocModal.invoiceNumber}</p>
                                    <p className="text-[11px] text-slate-500">{createdDocModal.date}</p>
                                    {createdDocModal.validUntil && <p className="text-[10px] font-semibold text-blue-700">Valid until {createdDocModal.validUntil}</p>}
                                    {createdDocModal.dueDate && Number(createdDocModal.balanceDue || 0) > 0 && (
                                        <p className="text-[10px] font-semibold text-amber-700">Due {createdDocModal.dueDate}</p>
                                    )}
                                </div>
                            </div>

                            <p className="mt-2.5 text-xs text-slate-600">
                                Client: <strong className="text-slate-900">{createdDocModal.customerName}</strong>
                                {createdDocModal.customerPhone ? ` · ${createdDocModal.customerPhone}` : ""}
                            </p>

                            <table className="mt-3 w-full text-left text-xs">
                                <thead>
                                    <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                                        <th className="py-1.5">Item</th>
                                        <th className="py-1.5 text-right">Qty</th>
                                        <th className="py-1.5 text-right">Rate</th>
                                        <th className="py-1.5 text-right">GST</th>
                                        <th className="py-1.5 text-right">Total</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {(createdDocModal.lines || []).map((l, idx) => (
                                        <tr key={idx}>
                                            <td className="py-2 pr-2 font-semibold text-slate-900">
                                                {l.name}
                                                {l.isMultiVariant && (
                                                    <span className="block text-[10px] font-bold text-indigo-700">
                                                        {l.customerVariantSummary || `Entry ${l.variantNumber} · Rate ${formatINR(l.effectiveUnitRate)} · ${l.gstPct}% GST`}
                                                    </span>
                                                )}
                                                <span className="block text-[10px] text-slate-400">HSN/SAC {l.hsn}</span>
                                            </td>
                                            <td className="py-2 text-right">{l.qty}</td>
                                            <td className="py-2 text-right">{formatINR(l.effectiveUnitRate)}</td>
                                            <td className="py-2 text-right font-bold text-blue-700">{l.gstPct}%</td>
                                            <td className="py-2 text-right font-bold">{formatINR(l.lineTotalInclGst)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>

                            <div className="mt-3 space-y-1 border-t border-slate-200 pt-2.5 text-xs">
                                <div className="flex justify-between text-slate-600">
                                    <span>Subtotal</span>
                                    <span className="font-bold">{formatINR(createdDocModal.taxableSubtotal)}</span>
                                </div>
                                {(createdDocModal.gstSlabs || []).map((slab) => (
                                    <div key={slab.gstPct} className="flex justify-between text-[11px] text-slate-500">
                                        <span>
                                            {createdDocModal.supplyType === "inter_state"
                                                ? `IGST ${slab.gstPct}%`
                                                : `GST ${slab.gstPct}% (CGST ${slab.gstPct / 2}% + SGST ${slab.gstPct / 2}%)`}
                                        </span>
                                        <span className="font-bold text-blue-700">{formatINR(slab.gstAmount)}</span>
                                    </div>
                                ))}
                                <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-black text-slate-900">
                                    <span>Grand Total</span>
                                    <span>{formatINR(createdDocModal.grandTotal)}</span>
                                </div>
                                {Number(createdDocModal.balanceDue || 0) > 0 && createdDocModal.docType !== "estimate" && createdDocModal.docType !== "quotation" && (
                                    <div className="flex justify-between text-xs font-bold text-amber-700">
                                        <span>Paid: {formatINR(createdDocModal.advancePaid)}</span>
                                        <span>Balance Due: {formatINR(createdDocModal.balanceDue)}</span>
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3 print:hidden">
                            <a
                                href={buildWhatsAppLink(createdDocModal.customerPhone, buildInvoiceWhatsAppText(createdDocModal, state.profile))}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 py-3 text-xs font-extrabold text-white"
                            >
                                <MessageCircle className="h-4 w-4" /> Send WhatsApp
                            </a>
                            <button
                                type="button"
                                onClick={() => window.print()}
                                className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-slate-900 py-3 text-xs font-extrabold text-white"
                            >
                                <Printer className="h-4 w-4" /> Print / PDF
                            </button>
                            {createdDocModal.docType && createdDocModal.docType !== "tax_invoice" ? (
                                <button
                                    type="button"
                                    onClick={() => convertDocToTaxInvoice(createdDocModal)}
                                    className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-blue-600 py-3 text-xs font-extrabold text-white"
                                >
                                    <ArrowRight className="h-4 w-4" /> Convert to Invoice
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => {
                                        downloadTextFile(`${createdDocModal.invoiceNumber}-Tally.xml`, generateTallySalesVoucherXml([createdDocModal], state.profile), "application/xml");
                                        notify("Downloaded Tally XML!");
                                    }}
                                    className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 py-3 text-xs font-extrabold text-slate-800"
                                >
                                    <Download className="h-4 w-4 text-blue-600" /> Tally XML
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* ===================================================== */}
            {/* MODAL: NEW CUSTOMER ORDER / SERVICE JOB               */}
            {/* ===================================================== */}
            {showNewJob && (
                <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-3 backdrop-blur-sm sm:items-center">
                    <form onSubmit={handleCreateJob} className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl">
                        <div className="flex items-center justify-between">
                            <h3 className="text-base font-black text-slate-900">Track New Order or Service</h3>
                            <button type="button" onClick={() => setShowNewJob(false)} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <div className="mt-4 space-y-3">
                            <input
                                required
                                placeholder="Customer Name *"
                                value={newJob.customerName}
                                onChange={(e) => setNewJob({ ...newJob, customerName: e.target.value })}
                                className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold"
                            />
                            <input
                                placeholder="WhatsApp Number"
                                value={newJob.customerPhone}
                                onChange={(e) => setNewJob({ ...newJob, customerPhone: e.target.value })}
                                className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm font-medium"
                            />
                            <input
                                placeholder="Type (e.g. Repair, Custom Order, Umrah Booking)"
                                value={newJob.jobType}
                                onChange={(e) => setNewJob({ ...newJob, jobType: e.target.value })}
                                className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm font-medium"
                            />
                            <input
                                required
                                placeholder="Item / Service Description *"
                                value={newJob.itemTitle}
                                onChange={(e) => setNewJob({ ...newJob, itemTitle: e.target.value })}
                                className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm font-medium"
                            />
                            <div className="grid grid-cols-2 gap-2.5">
                                <label className="rounded-2xl bg-slate-50 p-2.5">
                                    <span className="block text-[10px] font-bold uppercase text-slate-500">Total ₹</span>
                                    <input
                                        type="number"
                                        min="0"
                                        value={newJob.estimatedAmount}
                                        onChange={(e) => setNewJob({ ...newJob, estimatedAmount: e.target.value })}
                                        className="mt-0.5 w-full bg-transparent text-sm font-black"
                                    />
                                </label>
                                <label className="rounded-2xl bg-slate-50 p-2.5">
                                    <span className="block text-[10px] font-bold uppercase text-slate-500">Advance ₹</span>
                                    <input
                                        type="number"
                                        min="0"
                                        value={newJob.advancePaid}
                                        onChange={(e) => setNewJob({ ...newJob, advancePaid: e.target.value })}
                                        className="mt-0.5 w-full bg-transparent text-sm font-black"
                                    />
                                </label>
                            </div>
                        </div>

                        <button type="submit" className="btn-liquid mt-5 w-full justify-center rounded-2xl py-3 text-sm font-black">
                            Save &amp; Notify Customer
                        </button>
                    </form>
                </div>
            )}

            {/* ===================================================== */}
            {/* MODAL: WHATSAPP MESSAGE POPUP                         */}
            {/* ===================================================== */}
            {whatsappPopup && (
                <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-3 backdrop-blur-sm sm:items-center">
                    <div className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl">
                        <div className="flex items-center justify-between">
                            <h3 className="text-base font-black text-slate-900">Send Customer Update</h3>
                            <button type="button" onClick={() => setWhatsappPopup(null)} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
                                <X className="h-5 w-5" />
                            </button>
                        </div>
                        <p className="mt-1 text-xs font-semibold text-emerald-700">
                            {whatsappPopup.customerName} · {whatsappPopup.trigger}
                        </p>
                        <pre className="mt-3 whitespace-pre-wrap rounded-2xl border border-emerald-100 bg-emerald-50/70 p-3.5 font-sans text-xs leading-relaxed text-slate-800">
                            {whatsappPopup.body}
                        </pre>
                        <div className="mt-4 flex gap-2">
                            <a
                                href={buildWhatsAppLink(whatsappPopup.customerPhone, whatsappPopup.body)}
                                target="_blank"
                                rel="noreferrer"
                                onClick={() => setWhatsappPopup(null)}
                                className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3 text-sm font-extrabold text-white"
                            >
                                <MessageCircle className="h-4 w-4" /> Send on WhatsApp
                            </a>
                            <button
                                type="button"
                                onClick={() => copyText(whatsappPopup.body)}
                                className="rounded-2xl border border-slate-200 px-4 py-3 text-xs font-extrabold text-slate-700"
                            >
                                <Copy className="h-4 w-4" />
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ===================================================== */}
            {/* MODAL: SETTINGS & ACCOUNTANT EXPORTS                  */}
            {/* ===================================================== */}
            {showSettings && (
                <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-3 backdrop-blur-sm sm:items-center">
                    <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl">
                        <div className="flex items-center justify-between">
                            <h3 className="text-base font-black text-slate-900">Business Settings &amp; Exports</h3>
                            <button type="button" onClick={() => setShowSettings(false)} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <div className="mt-4 space-y-3">
                            <label className="block text-xs font-bold text-slate-600">
                                Business Name
                                <input
                                    value={state.profile.showroomName}
                                    onChange={(e) => setState((prev) => ({ ...prev, profile: { ...prev.profile, showroomName: e.target.value } }))}
                                    className="mt-1 w-full rounded-2xl border border-slate-200 px-3.5 py-2.5 text-sm font-bold text-slate-900"
                                />
                            </label>
                            <div className="grid grid-cols-2 gap-2.5">
                                <label className="block text-xs font-bold text-slate-600">
                                    GSTIN
                                    <input
                                        value={state.profile.gstin}
                                        onChange={(e) => setState((prev) => ({ ...prev, profile: { ...prev.profile, gstin: e.target.value } }))}
                                        className="mt-1 w-full rounded-2xl border border-slate-200 px-3.5 py-2.5 font-mono text-xs font-bold text-slate-900"
                                    />
                                </label>
                                <label className="block text-xs font-bold text-slate-600">
                                    WhatsApp / Phone
                                    <input
                                        value={state.profile.phone}
                                        onChange={(e) => setState((prev) => ({ ...prev, profile: { ...prev.profile, phone: e.target.value } }))}
                                        className="mt-1 w-full rounded-2xl border border-slate-200 px-3.5 py-2.5 text-xs font-bold text-slate-900"
                                    />
                                </label>
                            </div>
                            <label className="block text-xs font-bold text-slate-600">
                                Uncollected Item Reminder After (Days)
                                <input
                                    type="number"
                                    min="1"
                                    max="30"
                                    value={state.profile.uncollectedReminderDays || 2}
                                    onChange={(e) => setState((prev) => ({ ...prev, profile: { ...prev.profile, uncollectedReminderDays: Math.max(1, Number(e.target.value)) } }))}
                                    className="mt-1 w-28 rounded-2xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-900"
                                />
                            </label>
                        </div>

                        <div className="mt-5 space-y-2 border-t border-slate-100 pt-4">
                            <p className="text-xs font-extrabold text-slate-700">Export Invoices for Tally / Zoho ({state.invoices.length})</p>
                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={() => {
                                        downloadTextFile(`ORVA-Tally-Vouchers.xml`, generateTallySalesVoucherXml(state.invoices, state.profile), "application/xml");
                                        notify("Exported TallyPrime XML!");
                                    }}
                                    className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-blue-600 py-2.5 text-xs font-extrabold text-white"
                                >
                                    <Download className="h-3.5 w-3.5" /> Tally XML
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        downloadTextFile(`ORVA-Zoho-Invoices.csv`, generateZohoInvoicesCsv(state.invoices), "text/csv");
                                        notify("Exported Zoho CSV!");
                                    }}
                                    className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 py-2.5 text-xs font-extrabold text-white"
                                >
                                    <Download className="h-3.5 w-3.5" /> Zoho CSV
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ===================================================== */}
            {/* FLOATING STICKY BILL BAR (ZERO CONFUSION AFTER ADD!)  */}
            {/* ===================================================== */}
            {cart.length > 0 && activeView !== "sales" && (
                <div className="fixed bottom-16 left-1/2 z-40 w-[calc(100%-1.5rem)] max-w-xl -translate-x-1/2 sm:bottom-5 print:hidden">
                    <div className="flex items-center justify-between gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-white shadow-2xl ring-1 ring-white/15">
                        <div className="min-w-0">
                            <p className="text-[11px] font-bold text-sky-300">
                                {cart.reduce((s, c) => s + Number(c.qty || 1), 0)} item{cart.reduce((s, c) => s + Number(c.qty || 1), 0) === 1 ? "" : "s"} in Bill ({cart.length} line{cart.length === 1 ? "" : "s"})
                            </p>
                            <p className="truncate text-sm font-black sm:text-base">
                                {formatINR(billTotals.grandTotal)} <span className="text-xs font-semibold text-slate-300">incl. GST</span>
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => { setActiveView("sales"); setSalesSubTab("builder"); }}
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-black text-white transition hover:bg-blue-500 sm:text-sm"
                        >
                            Open Bill / Quote <ArrowRight className="h-4 w-4" />
                        </button>
                    </div>
                </div>
            )}

            {/* ===================================================== */}
            {/* THUMB-FRIENDLY MOBILE BOTTOM NAV BAR                  */}
            {/* ===================================================== */}
            <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/90 bg-white/95 px-2 py-1.5 backdrop-blur-md sm:hidden print:hidden">
                <div className="grid grid-cols-4 gap-1">
                    {[
                        { id: "home", label: "Home", icon: Home, badge: overdueDocs.length + uncollectedJobs.length, tone: "bg-rose-600" },
                        { id: "catalog", label: "Catalog", icon: Package, badge: state.products.length, tone: "bg-slate-700" },
                        { id: "sales", label: "Sales", icon: Receipt, badge: cart.length, tone: "bg-blue-600" },
                        { id: "customers", label: "Jobs", icon: Users, badge: readyJobsCount, tone: "bg-emerald-600" },
                    ].map((tab) => {
                        const Icon = tab.icon;
                        const active = activeView === tab.id;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveView(tab.id)}
                                className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-extrabold transition ${
                                    active ? "bg-blue-50 text-blue-700" : "text-slate-500"
                                }`}
                            >
                                <Icon className="h-4 w-4" />
                                <span>{tab.label}</span>
                                {tab.badge > 0 && (
                                    <span className={`absolute right-2.5 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-black text-white ${tab.tone}`}>
                                        {tab.badge}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>
            </nav>
        </div>
    );
}
