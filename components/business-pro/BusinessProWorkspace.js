"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
    AlertTriangle,
    ArrowRight,
    BellRing,
    Check,
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    Clock,
    Copy,
    Download,
    Eye,
    EyeOff,
    Film,
    Home,
    ImagePlus,
    Layers,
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
        products: base.products.map((p) => ({ ...p, trackStock: true })),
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

function mapSupabaseProductToCatalogItem(row) {
    const finalPrice = Math.max(0, Number(row.price || 0));
    const gstPct = Number(row.gst_pct ?? 18);
    const marginPct = Number(row.margin_pct ?? 15);
    const baseExclGst = gstPct > 0 ? round2(finalPrice / (1 + gstPct / 100)) : finalPrice;
    const derivedCost = row.cost_price && Number(row.cost_price) > 0
        ? Number(row.cost_price)
        : marginPct > 0
            ? round2(baseExclGst / (1 + marginPct / 100))
            : baseExclGst;

    return {
        id: `orva-${row.id}`,
        orvaProductId: row.id,
        itemType: row.item_type || "product",
        trackStock: row.track_stock !== false,
        productId: row.product_code || row.sku || String(row.id).slice(0, 6).toUpperCase(),
        name: row.product_name || row.name || "Untitled Item",
        category: row.category || "General",
        hsn: row.hsn_sac || "8301",
        unit: "Nos",
        costPrice: derivedCost,
        marginPct,
        minMarginPct: Number(row.min_margin_pct ?? 5),
        gstPct,
        stock: Number(row.stock ?? row.stock_quantity ?? 10),
        source: "ORVA Catalog",
        imageUrl: row.cleaned_image_url || row.image_url || "",
        notes: row.notes || row.description || "",
    };
}

export function BusinessProWorkspace() {
    const [storageKey, setStorageKey] = useState("orva_business_pro_v4");
    const [state, setState] = useState(() => buildUniversalStarterState());
    const [hydrated, setHydrated] = useState(false);
    const [syncingCatalog, setSyncingCatalog] = useState(false);
    const [activeView, setActiveView] = useState("home"); // "home" | "catalog" | "sales" | "customers"
    const [showProfit, setShowProfit] = useState(true);
    const [toast, setToast] = useState(null);

    // Catalog view state
    const [search, setSearch] = useState("");
    const [catalogLimit, setCatalogLimit] = useState(PAGE_SIZE);
    const [editingProductId, setEditingProductId] = useState(null);
    const [showAddItem, setShowAddItem] = useState(false);
    const [showImportModal, setShowImportModal] = useState(false);
    const [publishItem, setPublishItem] = useState(null);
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

    // Sales / Document Builder state
    const [salesFilter, setSalesFilter] = useState("all"); // "all" | "invoices" | "quotes" | "overdue"
    const [salesLimit, setSalesLimit] = useState(PAGE_SIZE);
    const [showNewDocDrawer, setShowNewDocDrawer] = useState(false);
    const [docType, setDocType] = useState("tax_invoice");
    const [selectedCustomerId, setSelectedCustomerId] = useState("");
    const [addingCustomer, setAddingCustomer] = useState(false);
    const [newCustName, setNewCustName] = useState("");
    const [newCustPhone, setNewCustPhone] = useState("");
    const [supplyType, setSupplyType] = useState("intra_state");
    const [cart, setCart] = useState(() => [makeCartLineFromProduct(buildUniversalStarterState().products[0])]);
    const [advancePaidInput, setAdvancePaidInput] = useState("");
    const [paymentDueDate, setPaymentDueDate] = useState("2026-12-22");
    const [showItemPicker, setShowItemPicker] = useState(false);
    const [createdDocModal, setCreatedDocModal] = useState(null);

    // Customers & Order/Service Tracker state
    const [jobFilter, setJobFilter] = useState("active");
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

    // Hydrate per-user state + merge real shared ORVA products from Supabase
    useEffect(() => {
        let active = true;
        const init = async () => {
            let scopedKey = "orva_business_pro_v4";
            let sharedProducts = [];

            try {
                const token = await getAuthToken();
                if (token) {
                    const res = await fetch("/api/business-pro", {
                        headers: { Authorization: `Bearer ${token}` },
                        cache: "no-store",
                    });
                    if (res.ok) {
                        const data = await res.json();
                        if (data.userId) scopedKey = `orva_business_pro_v4_${data.userId}`;
                        sharedProducts = (data.sharedProducts || []).map(mapSupabaseProductToCatalogItem);
                    }
                }
            } catch {}

            if (!active) return;
            setStorageKey(scopedKey);

            let loaded = buildUniversalStarterState();
            try {
                const raw = window.localStorage.getItem(scopedKey);
                if (raw) {
                    const parsed = JSON.parse(raw);
                    if (parsed?.products) loaded = parsed;
                }
            } catch {}

            // Merge live ORVA catalog items cleanly (keeping any saved local cost/margin/GST edits!)
            if (sharedProducts.length) {
                const existingByOrvaId = new Map(
                    (loaded.products || [])
                        .filter((p) => p.orvaProductId)
                        .map((p) => [String(p.orvaProductId), p])
                );
                const mergedShared = sharedProducts.map((sp) => {
                    const prev = existingByOrvaId.get(String(sp.orvaProductId));
                    if (!prev) return sp;
                    return {
                        ...sp,
                        costPrice: prev.costPrice,
                        marginPct: prev.marginPct,
                        gstPct: prev.gstPct,
                        hsn: prev.hsn || sp.hsn,
                        trackStock: prev.trackStock ?? sp.trackStock,
                    };
                });
                const localOnly = (loaded.products || []).filter((p) => !p.orvaProductId);
                loaded = {
                    ...loaded,
                    products: [...mergedShared, ...localOnly],
                };
            }

            setState(loaded);
            setSelectedCustomerId(loaded.customers?.[0]?.id || "");
            if (loaded.products?.length) {
                setCart([makeCartLineFromProduct(loaded.products[0])]);
            }
            setHydrated(true);
        };

        init();
        return () => { active = false; };
    }, []);

    useEffect(() => {
        if (!hydrated) return;
        try {
            window.localStorage.setItem(storageKey, JSON.stringify(state));
        } catch {}
    }, [state, hydrated, storageKey]);

    const syncItemsToSharedOrvaCatalog = async (itemsToSync = []) => {
        if (!itemsToSync.length) return;
        setSyncingCatalog(true);
        try {
            const token = await getAuthToken();
            if (!token) return;
            const payloadItems = itemsToSync.map((item) => {
                const calc = calculateProductPricing(item);
                return {
                    ...item,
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
            if (res.ok) {
                const data = await res.json();
                const synced = data.synced || [];
                if (synced.length) {
                    setState((prev) => ({
                        ...prev,
                        products: prev.products.map((p) => {
                            const match = synced.find((s) => s.product_code === p.productId && !p.orvaProductId);
                            return match ? { ...p, orvaProductId: match.id, source: "ORVA Catalog" } : p;
                        }),
                    }));
                }
            }
        } catch {
            // Local workspace stays intact even if offline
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

    const filteredCatalog = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return state.products;
        return state.products.filter(
            (p) =>
                p.name.toLowerCase().includes(q) ||
                p.productId.toLowerCase().includes(q) ||
                (p.category || "").toLowerCase().includes(q)
        );
    }, [state.products, search]);

    const filteredSales = useMemo(() => {
        return state.invoices.filter((inv) => {
            if (salesFilter === "invoices") return !inv.docType || inv.docType === "tax_invoice";
            if (salesFilter === "quotes") return inv.docType === "quotation" || inv.docType === "estimate" || inv.docType === "proforma";
            if (salesFilter === "overdue") return isInvoiceOverdue(inv).overdue;
            return true;
        });
    }, [state.invoices, salesFilter]);

    const filteredJobs = useMemo(() => {
        if (jobFilter === "ready_pickup") return state.jobs.filter((j) => j.stage === "ready_pickup");
        if (jobFilter === "delivered") return state.jobs.filter((j) => j.stage === "delivered");
        return state.jobs.filter((j) => j.stage !== "delivered");
    }, [state.jobs, jobFilter]);

    const publishPreview = useMemo(() => {
        if (!publishItem) return null;
        const calc = calculateProductPricing(publishItem);
        const seoProd = {
            product_name: publishItem.name,
            category: publishItem.category,
            price: calc.customerPriceInclGst,
            notes: publishItem.notes || `Available now at ${state.profile.showroomName}.`,
        };
        const baseDraft = `${publishItem.name} — ${state.profile.showroomName}\nPrice: ${formatINR(calc.customerPriceInclGst)} (Incl. ${publishItem.gstPct}% GST)\n${publishItem.notes || ""}`.trim();
        return {
            calc,
            caption: optimizeSocialCaptionForSeo({
                caption: baseDraft,
                product: seoProd,
                businessName: state.profile.showroomName,
                platform: "instagram",
                format: "reel",
            }),
        };
    }, [publishItem, state.profile.showroomName]);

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
        setState((prev) => ({
            ...prev,
            products: prev.products.map((p) => (p.id === id ? { ...p, [field]: value } : p)),
        }));
    };

    const handlePhotoPick = (file, targetId = null) => {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            const dataUrl = String(reader.result || "");
            if (targetId) {
                updateProduct(targetId, "imageUrl", dataUrl);
                notify("Photo updated");
            } else {
                setNewItem((prev) => ({ ...prev, imageUrl: dataUrl }));
            }
        };
        reader.readAsDataURL(file);
    };

    const handleCreateItem = async (e) => {
        e.preventDefault();
        if (!newItem.name.trim()) return;
        const sku = newItem.productId.trim() || `ITM-${state.products.length + 101}`;
        const created = {
            id: `bp-${Date.now()}`,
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
            source: "Added",
            imageUrl: newItem.imageUrl || state.products[0]?.imageUrl || "",
            notes: "",
        };
        setState((prev) => ({ ...prev, products: [created, ...prev.products] }));
        setShowAddItem(false);
        setNewItem({ productId: "", name: "", category: "", hsn: "8301", unit: "Nos", costPrice: "1000", marginPct: "15", gstPct: "18", trackStock: true, stock: "20", imageUrl: "" });
        notify(`Saved "${created.name}" & synced to ORVA studios`);
        await syncItemsToSharedOrvaCatalog([created]);
    };

    const handleImportFile = async (file) => {
        if (!file) return;
        const text = await file.text();
        const isXml = file.name.toLowerCase().endsWith(".xml") || text.trim().startsWith("<");
        const imported = (isXml ? parseTallyStockXml(text) : parseInventoryCsv(text, "Imported")).map((i) => ({
            ...i,
            trackStock: i.itemType !== "service",
        }));
        if (!imported.length) return notify("Could not read rows from that file. Try our sample file.");
        setState((prev) => ({ ...prev, products: [...imported, ...prev.products] }));
        setShowImportModal(false);
        notify(`Imported ${imported.length} items & synced to ORVA studios`);
        await syncItemsToSharedOrvaCatalog(imported);
    };

    const handleSampleImport = async (kind) => {
        const imported = (kind === "tally"
            ? parseTallyStockXml(sampleTallyStockXml())
            : parseInventoryCsv(sampleServicePackagesCsv(), "Sample CSV")
        ).map((i) => ({ ...i, trackStock: i.itemType !== "service" }));
        setState((prev) => ({ ...prev, products: [...imported, ...prev.products] }));
        setShowImportModal(false);
        notify(`Imported ${imported.length} sample items & synced to ORVA studios`);
        await syncItemsToSharedOrvaCatalog(imported);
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

        setState((prev) => ({
            ...prev,
            invoices: [doc, ...prev.invoices],
            products: cfg.deductsStock
                ? prev.products.map((p) => {
                    if (!p.trackStock) return p;
                    const billedQty = cart
                        .filter((c) => c.productRefId === p.id)
                        .reduce((sum, c) => sum + Number(c.qty || 0), 0);
                    return billedQty > 0 ? { ...p, stock: Math.max(0, Number(p.stock || 0) - billedQty) } : p;
                })
                : prev.products,
            messages: [msg, ...prev.messages],
        }));

        setShowNewDocDrawer(false);
        setCreatedDocModal(doc);
        setActiveView("sales");
        notify(`${cfg.label} ${invoiceNumber} created!`);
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
        <div className="pb-16 text-[var(--ink)]">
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

            <div className="mx-auto max-w-5xl space-y-5">
                {/* ===================================================== */}
                {/* UNIVERSAL LIQUID HEADER — 4 CLEAN SCREENS             */}
                {/* ===================================================== */}
                <div className="dashboard-panel p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                            <p className="text-[11px] font-bold uppercase tracking-widest text-[var(--accent)]">
                                Business Pro Studio
                            </p>
                            <h2 className="truncate text-lg font-extrabold tracking-tight text-[var(--ink)] sm:text-2xl">
                                {state.profile.showroomName}
                            </h2>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setShowProfit((v) => !v)}
                                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50/90 px-3 py-1.5 text-xs font-extrabold text-emerald-800 transition hover:bg-emerald-100"
                                title="Hide or show private cost & profit numbers"
                            >
                                {showProfit ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                                <span>{showProfit ? `Profit ${formatINR(kpis.profit)}` : "Hidden"}</span>
                            </button>

                            <button
                                type="button"
                                onClick={() => setShowSettings(true)}
                                className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100"
                                title="Business Settings & Tally/Zoho Export"
                            >
                                <Settings className="h-4 w-4" />
                            </button>
                        </div>
                    </div>

                    {/* 4 Universal Navigation Pills — Works for Every Business */}
                    <div className="mt-4 grid grid-cols-4 gap-1.5 rounded-2xl bg-slate-100/90 p-1.5">
                        {[
                            { id: "home", label: "Home", icon: Home, badge: overdueDocs.length + uncollectedJobs.length, badgeTone: "bg-rose-600" },
                            { id: "catalog", label: "Catalog", icon: Package, badge: 0 },
                            { id: "sales", label: "Sales", icon: Receipt, badge: cart.length, badgeTone: "bg-blue-600" },
                            { id: "customers", label: "Customers", icon: Users, badge: readyJobsCount, badgeTone: "bg-emerald-600" },
                        ].map((tab) => {
                            const Icon = tab.icon;
                            const active = activeView === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setActiveView(tab.id)}
                                    className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold transition sm:text-sm ${
                                        active
                                            ? "bg-white text-blue-700 shadow-sm"
                                            : "text-slate-600 hover:text-slate-900"
                                    }`}
                                >
                                    <Icon className="h-4 w-4 shrink-0" />
                                    <span className="truncate">{tab.label}</span>
                                    {tab.badge > 0 && (
                                        <span className={`hidden rounded-full px-1.5 py-0.5 text-[10px] font-black text-white sm:inline ${tab.badgeTone}`}>
                                            {tab.badge}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* ===================================================== */}
                {/* VIEW 1: HOME (5-SECOND OWNER OVERVIEW & REMINDERS)    */}
                {/* ===================================================== */}
                {activeView === "home" && (
                    <div className="space-y-5">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <div className="dashboard-card p-5">
                                <p className="text-xs font-bold text-slate-500">Total Sales (Excl. GST)</p>
                                <p className="mt-1.5 text-2xl font-black text-slate-900">{formatINR(kpis.sales)}</p>
                                <p className="mt-1 text-xs text-slate-500">{state.invoices.length} bills &amp; quotes</p>
                            </div>
                            <div className="rounded-3xl border border-emerald-200 bg-emerald-50/70 p-5">
                                <p className="text-xs font-bold text-emerald-700">Your Net Profit</p>
                                <p className="mt-1.5 text-2xl font-black text-emerald-900">
                                    {showProfit ? formatINR(kpis.profit) : "••••••"}
                                </p>
                                <p className="mt-1 text-xs text-emerald-800/80">Private owner view</p>
                            </div>
                            <div className="dashboard-card p-5">
                                <p className="text-xs font-bold text-slate-500">Pending Receivable</p>
                                <p className="mt-1.5 text-2xl font-black text-amber-700">{formatINR(kpis.receivable)}</p>
                                <p className="mt-1 text-xs text-slate-500">{overdueDocs.length} overdue bill(s)</p>
                            </div>
                        </div>

                        {/* Quick Actions */}
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                            <button
                                type="button"
                                onClick={() => { setActiveView("sales"); setShowNewDocDrawer(true); }}
                                className="dashboard-card flex flex-col items-start gap-2 p-4 text-left transition hover:border-blue-400 hover:shadow-md"
                            >
                                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                                    <Receipt className="h-5 w-5" />
                                </span>
                                <span className="text-sm font-extrabold text-slate-900">New Quote / Bill</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => { setActiveView("catalog"); setShowAddItem(true); }}
                                className="dashboard-card flex flex-col items-start gap-2 p-4 text-left transition hover:border-blue-400 hover:shadow-md"
                            >
                                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                                    <Plus className="h-5 w-5" />
                                </span>
                                <span className="text-sm font-extrabold text-slate-900">Add Item</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => { setActiveView("customers"); setShowNewJob(true); }}
                                className="dashboard-card flex flex-col items-start gap-2 p-4 text-left transition hover:border-blue-400 hover:shadow-md"
                            >
                                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                                    <Users className="h-5 w-5" />
                                </span>
                                <span className="text-sm font-extrabold text-slate-900">Track Order / Job</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => { setActiveView("catalog"); setShowImportModal(true); }}
                                className="dashboard-card flex flex-col items-start gap-2 p-4 text-left transition hover:border-blue-400 hover:shadow-md"
                            >
                                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
                                    <Upload className="h-5 w-5" />
                                </span>
                                <span className="text-sm font-extrabold text-slate-900">Import Tally / CSV</span>
                            </button>
                        </div>

                        {/* Needs Attention Today (Overdue Bills, Uncollected Items, Open Quotes) */}
                        <div className="dashboard-card p-5">
                            <div className="flex items-center gap-2">
                                <BellRing className="h-4 w-4 text-amber-600" />
                                <h3 className="text-sm font-black text-slate-900">Needs Attention Today</h3>
                            </div>

                            {overdueDocs.length === 0 && uncollectedJobs.length === 0 && pendingQuotes.length === 0 ? (
                                <p className="mt-3 text-xs text-slate-500">All caught up! No overdue bills or uncollected items right now.</p>
                            ) : (
                                <div className="mt-3 space-y-2.5">
                                    {overdueDocs.map((inv) => {
                                        const { daysOverdue } = isInvoiceOverdue(inv);
                                        return (
                                            <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50/60 p-3.5">
                                                <div>
                                                    <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-black text-white">
                                                        Overdue {daysOverdue}d
                                                    </span>
                                                    <p className="mt-1 text-sm font-extrabold text-slate-900">
                                                        {inv.customerName} · {inv.invoiceNumber}
                                                    </p>
                                                    <p className="text-xs text-slate-600">
                                                        Balance Due: <strong>{formatINR(inv.balanceDue)}</strong> (Due {inv.dueDate})
                                                    </p>
                                                </div>
                                                <div className="flex gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => sendOverdueBillReminder(inv)}
                                                        className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-rose-700"
                                                    >
                                                        <MessageCircle className="h-3.5 w-3.5" /> Remind
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => markInvoicePaid(inv.id)}
                                                        className="rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs font-extrabold text-emerald-700"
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
                                            <div key={job.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/60 p-3.5">
                                                <div>
                                                    <span className="rounded-full bg-amber-600 px-2 py-0.5 text-[10px] font-black text-white">
                                                        Not Collected · {days}d
                                                    </span>
                                                    <p className="mt-1 text-sm font-extrabold text-slate-900">
                                                        {job.customerName} · {job.jobNumber}
                                                    </p>
                                                    <p className="text-xs text-slate-600">{job.itemTitle}</p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => sendJobReminder(job, "uncollected")}
                                                    className="inline-flex items-center gap-1 rounded-xl bg-amber-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-amber-700"
                                                >
                                                    <MessageCircle className="h-3.5 w-3.5" /> Send Reminder
                                                </button>
                                            </div>
                                        );
                                    })}

                                    {pendingQuotes.slice(0, 3).map((q) => (
                                        <div key={q.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-blue-100 bg-blue-50/50 p-3.5">
                                            <div>
                                                <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-black text-white">
                                                    {getDocTypeConfig(q.docType).shortLabel}
                                                </span>
                                                <p className="mt-1 text-sm font-extrabold text-slate-900">
                                                    {q.customerName} · {q.invoiceNumber}
                                                </p>
                                                <p className="text-xs text-slate-600">Amount: {formatINR(q.grandTotal)}</p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => convertDocToTaxInvoice(q)}
                                                className="rounded-xl bg-blue-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-blue-700"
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
                {/* VIEW 2: CATALOG (SHARED WITH ORVA STUDIOS!)           */}
                {/* ===================================================== */}
                {activeView === "catalog" && (
                    <div className="space-y-4">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                            <div className="flex flex-1 gap-2">
                                <button
                                    type="button"
                                    onClick={() => setShowAddItem(true)}
                                    className="btn-liquid flex-1 justify-center rounded-2xl py-3 text-sm font-extrabold sm:flex-none sm:px-5"
                                >
                                    <Plus className="h-4 w-4" /> Add Item
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowImportModal(true)}
                                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-800 shadow-sm hover:bg-slate-50 sm:flex-none"
                                >
                                    <Upload className="h-4 w-4 text-blue-600" /> Import Tally / CSV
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

                        {syncingCatalog && (
                            <p className="text-xs font-semibold text-blue-600">Syncing items with your ORVA Reel, Carousel &amp; Story studios...</p>
                        )}

                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            {filteredCatalog.slice(0, catalogLimit).map((p) => {
                                const calc = calculateProductPricing(p);
                                const isEditing = editingProductId === p.id;
                                const billInfo = cartInfoForProduct(p);

                                return (
                                    <div key={p.id} className="dashboard-card p-4 transition hover:shadow-md">
                                        <div className="flex gap-3.5">
                                            <label className="relative h-20 w-20 shrink-0 cursor-pointer overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 sm:h-24 sm:w-24">
                                                {p.imageUrl ? (
                                                    <img src={p.imageUrl} alt={p.name} className="h-full w-full object-cover" />
                                                ) : (
                                                    <div className="flex h-full w-full items-center justify-center text-slate-400">
                                                        <Package className="h-7 w-7" />
                                                    </div>
                                                )}
                                                <span className="absolute bottom-1 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-slate-900/75 text-white">
                                                    <ImagePlus className="h-3 w-3" />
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
                                                    <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-600">
                                                        {p.productId}
                                                    </span>
                                                    {p.trackStock && (
                                                        <span className="text-[11px] font-semibold text-slate-400">Stock: {p.stock}</span>
                                                    )}
                                                </div>

                                                <h3 className="mt-1 line-clamp-2 text-sm font-extrabold leading-snug text-slate-900 sm:text-base">
                                                    {p.name}
                                                </h3>

                                                <div className="mt-2 flex flex-wrap items-baseline gap-2">
                                                    <span className="text-lg font-black text-slate-900">
                                                        {formatINR(calc.customerPriceInclGst)}
                                                    </span>
                                                    <span className="text-xs font-semibold text-slate-500">
                                                        incl. {p.gstPct}% GST
                                                    </span>
                                                    {showProfit && (
                                                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-emerald-700">
                                                            +{formatINR(calc.profitPerUnit)} ({p.marginPct}%)
                                                        </span>
                                                    )}
                                                </div>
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
                                                        onClick={() => setEditingProductId(null)}
                                                        className="ml-auto rounded-full bg-slate-900 px-3 py-1 text-xs font-bold text-white"
                                                    >
                                                        Done
                                                    </button>
                                                </div>
                                            </div>
                                        )}

                                        <div className="mt-4 flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={() => addToBill(p)}
                                                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs font-extrabold transition sm:text-sm ${
                                                    billInfo.hasDifferentTermsInCart
                                                        ? "bg-indigo-600 text-white hover:bg-indigo-700"
                                                        : billInfo.totalQty > 0
                                                            ? "bg-blue-50 text-blue-700 ring-1 ring-blue-300"
                                                            : "bg-slate-900 text-white hover:bg-slate-800"
                                                }`}
                                            >
                                                {billInfo.hasDifferentTermsInCart ? (
                                                    <>
                                                        <Plus className="h-4 w-4" /> Add as Entry #{billInfo.variantCount + 1}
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
                                                onClick={() => setPublishItem(p)}
                                                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-blue-600 py-2.5 text-xs font-extrabold text-white transition hover:bg-blue-700 sm:text-sm"
                                            >
                                                <Share2 className="h-4 w-4" /> Post to IG &amp; FB
                                            </button>

                                            <button
                                                type="button"
                                                onClick={() => setEditingProductId(isEditing ? null : p.id)}
                                                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border transition ${
                                                    isEditing
                                                        ? "border-blue-500 bg-blue-50 text-blue-700"
                                                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                                                }`}
                                                title="Edit Cost, Margin % & GST %"
                                            >
                                                <SlidersHorizontal className="h-4 w-4" />
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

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
                {/* VIEW 3: SALES (CLEAN LIST + FOCUSED BILL BUILDER)     */}
                {/* ===================================================== */}
                {activeView === "sales" && (
                    <div className="space-y-4">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <button
                                type="button"
                                onClick={() => setShowNewDocDrawer((v) => !v)}
                                className="btn-liquid justify-center rounded-2xl px-5 py-3 text-sm font-extrabold"
                            >
                                <Plus className="h-4 w-4" />
                                {showNewDocDrawer ? "Hide Draft Builder" : `New Quote / Bill (${cart.length} item${cart.length === 1 ? "" : "s"} ready)`}
                            </button>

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
                        </div>

                        {/* Focused Bill / Quote / Proforma Builder (Always Accessible or Auto-Opened When Items Are Added) */}
                        {(showNewDocDrawer || cart.length > 0) && (
                            <div className="dashboard-panel border border-blue-200/80 p-4 sm:p-5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <h3 className="text-sm font-black text-slate-900">Active Draft Builder</h3>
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
                                                {state.products.map((p) => {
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

                        {/* Clean Saved Invoices, Quotes & Overdue List */}
                        <div className="dashboard-card divide-y divide-slate-100">
                            {filteredSales.slice(0, salesLimit).map((inv) => {
                                const cfg = getDocTypeConfig(inv.docType);
                                const { overdue, daysOverdue } = isInvoiceOverdue(inv);
                                const isConvertible = inv.docType && inv.docType !== "tax_invoice";
                                return (
                                    <div key={inv.id} className="p-4">
                                        <div className="flex flex-wrap items-start justify-between gap-2">
                                            <button type="button" onClick={() => setCreatedDocModal(inv)} className="text-left hover:text-blue-700">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold text-slate-700">
                                                        {cfg.shortLabel}
                                                    </span>
                                                    <span className="font-mono text-xs font-black text-slate-900">{inv.invoiceNumber}</span>
                                                    {overdue && (
                                                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-black text-rose-700">
                                                            Overdue {daysOverdue}d
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="mt-1 text-sm font-extrabold text-slate-900">{inv.customerName}</p>
                                                <p className="text-xs text-slate-500">
                                                    {inv.date} · {inv.lines?.length || 0} line(s)
                                                    {Number(inv.balanceDue || 0) > 0 && !isConvertible ? ` · Balance ${formatINR(inv.balanceDue)}` : !isConvertible ? " · Paid ✓" : ""}
                                                </p>
                                            </button>

                                            <div className="text-right">
                                                <p className="text-base font-black text-slate-900">{formatINR(inv.grandTotal)}</p>
                                                {showProfit && (
                                                    <p className="text-xs font-bold text-emerald-700">Profit +{formatINR(inv.totalProfit)}</p>
                                                )}
                                            </div>
                                        </div>

                                        <div className="mt-2.5 flex flex-wrap gap-2">
                                            <button
                                                type="button"
                                                onClick={() => setCreatedDocModal(inv)}
                                                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                                            >
                                                Open / Print
                                            </button>
                                            {overdue && (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={() => sendOverdueBillReminder(inv)}
                                                        className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-rose-700"
                                                    >
                                                        <BellRing className="h-3.5 w-3.5" /> Overdue Reminder
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => markInvoicePaid(inv.id)}
                                                        className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-extrabold text-emerald-800"
                                                    >
                                                        Mark Paid
                                                    </button>
                                                </>
                                            )}
                                            {isConvertible && (
                                                <button
                                                    type="button"
                                                    onClick={() => convertDocToTaxInvoice(inv)}
                                                    className="rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-blue-700"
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
                    </div>
                )}

                {/* ===================================================== */}
                {/* VIEW 4: CUSTOMERS (UNIVERSAL TRACKER & FOLLOW-UPS)    */}
                {/* ===================================================== */}
                {activeView === "customers" && (
                    <div className="space-y-4">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <button
                                type="button"
                                onClick={() => setShowNewJob(true)}
                                className="btn-liquid justify-center rounded-2xl px-5 py-3 text-sm font-extrabold"
                            >
                                <Plus className="h-4 w-4" /> New Order / Service Job
                            </button>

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

                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            {filteredJobs.map((job) => {
                                const step = stageIdx(job.stage);
                                const balance = Math.max(0, Number(job.estimatedAmount || 0) - Number(job.advancePaid || 0));
                                const uncollectedDays = getUncollectedDays(job);
                                const currentStageObj = UNIVERSAL_STAGES[step] || UNIVERSAL_STAGES[0];
                                const nextStageObj = UNIVERSAL_STAGES[step + 1] || null;

                                return (
                                    <div key={job.id} className={`dashboard-card p-5 ${uncollectedDays >= uncollectedThreshold ? "ring-1 ring-amber-300" : ""}`}>
                                        <div className="flex items-start justify-between gap-2">
                                            <div>
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-extrabold text-slate-700">
                                                        {job.jobNumber}
                                                    </span>
                                                    <span className="text-xs font-bold text-blue-600">{job.jobType}</span>
                                                    {uncollectedDays >= uncollectedThreshold && (
                                                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black text-amber-800">
                                                            <Clock className="h-3 w-3" /> Not Collected · {uncollectedDays}d
                                                        </span>
                                                    )}
                                                </div>
                                                <h3 className="mt-1.5 text-base font-black text-slate-900">{job.customerName}</h3>
                                                <p className="text-sm font-medium text-slate-600">{job.itemTitle}</p>
                                            </div>
                                            <div className="text-right">
                                                <p className="text-[11px] font-semibold text-slate-400">Balance</p>
                                                <p className={`text-base font-black ${balance > 0 ? "text-amber-700" : "text-emerald-700"}`}>
                                                    {balance > 0 ? formatINR(balance) : "Paid"}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="mt-4 grid grid-cols-4 gap-1.5">
                                            {UNIVERSAL_STAGES.map((st, idx) => (
                                                <div key={st.id} className="space-y-1">
                                                    <div className={`h-1.5 rounded-full ${idx <= step ? "bg-emerald-500" : "bg-slate-200"}`} />
                                                    <p className={`truncate text-[10px] font-bold ${idx === step ? "text-slate-900" : "text-slate-400"}`}>
                                                        {st.shortLabel}
                                                    </p>
                                                </div>
                                            ))}
                                        </div>

                                        <div className="mt-4 flex flex-wrap gap-2">
                                            {job.stage === "ready_pickup" ? (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={() => sendJobReminder(job, uncollectedDays >= uncollectedThreshold ? "uncollected" : "auto")}
                                                        className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs font-extrabold text-white sm:text-sm ${
                                                            uncollectedDays >= uncollectedThreshold ? "bg-amber-600 hover:bg-amber-700" : "bg-emerald-600 hover:bg-emerald-700"
                                                        }`}
                                                    >
                                                        <MessageCircle className="h-4 w-4" />
                                                        {uncollectedDays >= uncollectedThreshold ? "Remind Uncollected" : "Send Ready Alert"}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => advanceJobStage(job, "delivered")}
                                                        className="rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-extrabold text-slate-700 hover:bg-slate-50"
                                                    >
                                                        Mark Done
                                                    </button>
                                                </>
                                            ) : nextStageObj ? (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={() => advanceJobStage(job, nextStageObj.id)}
                                                        className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs font-extrabold text-white sm:text-sm ${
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
                                                            className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-extrabold text-amber-800"
                                                        >
                                                            Remind Balance
                                                        </button>
                                                    )}
                                                </>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() => sendJobReminder(job, "auto")}
                                                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white py-2.5 text-xs font-extrabold text-slate-700"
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
                    </div>
                </div>
            )}

            {/* ===================================================== */}
            {/* MODAL: POST TO INSTAGRAM & FACEBOOK                   */}
            {/* ===================================================== */}
            {publishItem && publishPreview && (
                <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-3 backdrop-blur-sm sm:items-center">
                    <div className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl">
                        <div className="flex items-center justify-between">
                            <h3 className="text-base font-black text-slate-900">Publish to Instagram &amp; Facebook</h3>
                            <button type="button" onClick={() => setPublishItem(null)} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <div className="mt-3 flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
                            {publishItem.imageUrl ? (
                                <img src={publishItem.imageUrl} alt={publishItem.name} className="h-14 w-14 rounded-xl object-cover" />
                            ) : (
                                <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-slate-200 text-slate-500">
                                    <Package className="h-6 w-6" />
                                </div>
                            )}
                            <div className="min-w-0">
                                <p className="truncate text-sm font-extrabold text-slate-900">{publishItem.name}</p>
                                <p className="text-xs font-bold text-blue-700">{formatINR(publishPreview.calc.customerPriceInclGst)} incl. GST</p>
                            </div>
                        </div>

                        <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50 p-3">
                            <div className="flex items-center justify-between">
                                <span className="text-[11px] font-extrabold text-slate-500">Ready-to-Post Caption</span>
                                <button
                                    type="button"
                                    onClick={() => copyText(publishPreview.caption)}
                                    className="inline-flex items-center gap-1 text-xs font-bold text-blue-600"
                                >
                                    <Copy className="h-3.5 w-3.5" /> Copy
                                </button>
                            </div>
                            <pre className="mt-1.5 max-h-36 overflow-y-auto whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-700">
                                {publishPreview.caption}
                            </pre>
                        </div>

                        <div className="mt-4 grid grid-cols-2 gap-2">
                            <Link href="/dashboard/reel-studio" className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-blue-600 py-3 text-xs font-extrabold text-white">
                                <Film className="h-4 w-4" /> Reel Studio
                            </Link>
                            <Link href="/dashboard/carousel-studio" className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-slate-900 py-3 text-xs font-extrabold text-white">
                                <Layers className="h-4 w-4" /> Carousel Studio
                            </Link>
                            <Link href="/dashboard/story-studio" className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white py-2.5 text-xs font-extrabold text-slate-800">
                                <Smartphone className="h-4 w-4 text-emerald-600" /> Story Studio
                            </Link>
                            <Link href="/dashboard?view=growth-autopilot" className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white py-2.5 text-xs font-extrabold text-slate-800">
                                <ArrowRight className="h-4 w-4 text-blue-600" /> Schedule Post
                            </Link>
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
        </div>
    );
}
