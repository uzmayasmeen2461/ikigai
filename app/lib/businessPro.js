import { formatINR } from "./pricing";

export const BUSINESS_PRO_STORAGE_KEY = "orva_business_pro_v3";

export const GST_SLABS = [0, 5, 12, 18, 28];
export const MARGIN_PRESETS = [5, 8, 10, 15, 20, 25];

export const DOC_TYPES = [
    { id: "tax_invoice", label: "Tax Invoice", shortLabel: "Tax Invoice", prefix: "INV", heading: "TAX INVOICE", deductsStock: true },
    { id: "proforma", label: "Proforma Invoice", shortLabel: "Proforma", prefix: "PI", heading: "PROFORMA INVOICE", deductsStock: false },
    { id: "quotation", label: "Quotation", shortLabel: "Quotation", prefix: "QTN", heading: "QUOTATION", deductsStock: false },
    { id: "estimate", label: "Estimate", shortLabel: "Estimate", prefix: "EST", heading: "ESTIMATE", deductsStock: false },
];

export function getDocTypeConfig(docTypeId = "tax_invoice") {
    return DOC_TYPES.find((d) => d.id === docTypeId) || DOC_TYPES[0];
}

export function daysBetween(isoDateStr, nowDate = new Date()) {
    if (!isoDateStr) return 0;
    const d = new Date(isoDateStr);
    if (Number.isNaN(d.getTime())) return 0;
    const diffMs = nowDate.getTime() - d.getTime();
    return Math.floor(diffMs / (24 * 60 * 60 * 1000));
}

export function isInvoiceOverdue(invoice = {}, nowDate = new Date()) {
    if (!invoice) return { overdue: false, daysOverdue: 0 };
    if (invoice.docType && invoice.docType !== "tax_invoice" && invoice.docType !== "proforma") {
        return { overdue: false, daysOverdue: 0 };
    }
    const bal = Number(invoice.balanceDue || 0);
    if (bal <= 0 || !invoice.dueDate) return { overdue: false, daysOverdue: 0 };
    const days = daysBetween(invoice.dueDate, nowDate);
    return { overdue: days > 0, daysOverdue: Math.max(0, days) };
}

export function getUncollectedDays(job = {}, nowDate = new Date()) {
    if (!job || job.stage !== "ready_pickup") return 0;
    const refDate = job.readyAt || job.updatedAt || job.createdAt;
    return Math.max(0, daysBetween(refDate, nowDate));
}

export const BUSINESS_MODES = {
    hybrid: {
        id: "hybrid",
        label: "Products + Services",
        shortLabel: "All-in-One",
        tagline: "Sell physical items & offer services together",
        catalogTab: "Catalog",
        catalogHint: "Add products or service packages, set your margin & GST, and post to IG & FB.",
        billingTab: "Create Bill",
        billingHint: "Pick items or packages — ORVA calculates your profit, GST & balance due.",
        customersTab: "Customers",
        customersHint: "Track every order, repair, or booking and notify clients on WhatsApp in 1 tap.",
        itemSingular: "Item / Service",
        addButton: "Add Item / Service",
        newTrackButton: "New Order / Booking",
        stages: [
            { id: "received", label: "Logged / Inquiry", shortLabel: "Logged", nextBtn: "Start Processing" },
            { id: "in_progress", label: "In Progress", shortLabel: "Working", nextBtn: "Mark Ready & Notify" },
            { id: "ready_pickup", label: "Ready / Confirmed", shortLabel: "Ready", nextBtn: "Mark Completed" },
            { id: "delivered", label: "Completed", shortLabel: "Done", nextBtn: null },
        ],
        jobTypes: ["Order", "Repair", "Service Booking"],
    },
    product: {
        id: "product",
        label: "Retail & Showroom",
        shortLabel: "Products",
        tagline: "Hardware, electronics, optical, jewellery & boutiques",
        catalogTab: "Products",
        catalogHint: "Manage product photos, purchase cost, individual margin % & GST, and post to IG & FB.",
        billingTab: "Create Bill",
        billingHint: "Mix different margins & GST slabs (5%, 12%, 18%) on one clean GST invoice.",
        customersTab: "Customers",
        customersHint: "Track customer orders & repairs — send WhatsApp pickup alerts in 1 tap.",
        itemSingular: "Product",
        addButton: "Add Product",
        newTrackButton: "New Order / Repair",
        stages: [
            { id: "received", label: "Order / Repair Logged", shortLabel: "Logged", nextBtn: "Start Work" },
            { id: "in_progress", label: "Work In Progress", shortLabel: "Working", nextBtn: "Mark Ready for Pickup" },
            { id: "ready_pickup", label: "Ready for Pickup", shortLabel: "Ready", nextBtn: "Mark Delivered" },
            { id: "delivered", label: "Delivered", shortLabel: "Delivered", nextBtn: null },
        ],
        jobTypes: ["Repair", "Custom Order", "Delivery"],
    },
    service: {
        id: "service",
        label: "Travel, Umrah & Services",
        shortLabel: "Services",
        tagline: "Umrah & travel agencies, clinics, salons & agencies",
        catalogTab: "Packages",
        catalogHint: "Create packages & services with base cost, agency margin % & GST, and promote on IG & FB.",
        billingTab: "Create Invoice",
        billingHint: "Create clean GST invoices & quotes with advance paid and balance due.",
        customersTab: "Bookings",
        customersHint: "Track client inquiries, documents, visas & confirmations with 1-tap WhatsApp updates.",
        itemSingular: "Package / Service",
        addButton: "Add Package",
        newTrackButton: "New Booking / Lead",
        stages: [
            { id: "received", label: "Inquiry / Docs Collected", shortLabel: "Docs", nextBtn: "Start Processing" },
            { id: "in_progress", label: "Visa / Booking Processing", shortLabel: "Processing", nextBtn: "Confirm & Notify Client" },
            { id: "ready_pickup", label: "Confirmed / Tickets Ready", shortLabel: "Confirmed", nextBtn: "Mark Completed" },
            { id: "delivered", label: "Completed / Departed", shortLabel: "Completed", nextBtn: null },
        ],
        jobTypes: ["Umrah Package", "Visa & Ticket", "Custom Tour"],
    },
};

export function getModeConfig(modeId = "hybrid") {
    return BUSINESS_MODES[modeId] || BUSINESS_MODES.hybrid;
}

function makeThumb(bg1, bg2, iconText, badge) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${bg1}"/>
          <stop offset="100%" stop-color="${bg2}"/>
        </linearGradient>
      </defs>
      <rect width="320" height="320" rx="28" fill="url(#g)"/>
      <circle cx="160" cy="138" r="72" fill="rgba(255,255,255,0.16)"/>
      <text x="160" y="158" font-size="62" text-anchor="middle" font-family="Apple Color Emoji,Segoe UI Emoji,sans-serif">${iconText}</text>
      <rect x="48" y="236" width="224" height="38" rx="19" fill="rgba(15,23,42,0.52)"/>
      <text x="160" y="260" font-size="15" font-weight="700" fill="#ffffff" text-anchor="middle" font-family="-apple-system,Segoe UI,sans-serif">${badge}</text>
    </svg>`;
    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

// ============================================================
// PRESET 1: RETAIL & HARDWARE SHOWROOM
// ============================================================

export const PRODUCT_PRESET = {
    mode: "product",
    profile: {
        showroomName: "Apex Hardware & Tools Showroom",
        gstin: "27AABCA4521K1Z8",
        state: "Maharashtra",
        phone: "+91 92813 07982",
        address: "Shop 14, Main Industrial Market, Pune",
        invoicePrefix: "APX-26",
        minMarginAlertPct: 7,
    },
    products: [
        {
            id: "bp-1",
            itemType: "product",
            productId: "HDW-101",
            name: "Brass Mortise Door Lock Set",
            category: "Door Hardware",
            hsn: "8301",
            unit: "Set",
            costPrice: 1000,
            marginPct: 10,
            minMarginPct: 6,
            gstPct: 5,
            stock: 28,
            durationLabel: "",
            source: "TallyPrime",
            imageUrl: makeThumb("#1d4ed8", "#1e3a8a", "🔐", "HDW-101 · 5% GST"),
            notes: "Solid satin brass finish with 3 computerized keys & 5-year warranty.",
        },
        {
            id: "bp-2",
            itemType: "product",
            productId: "HDW-102",
            name: "Soft-Close Stainless Cabinet Hinges (Pack of 4)",
            category: "Furniture Fittings",
            hsn: "8302",
            unit: "Pack",
            costPrice: 400,
            marginPct: 15,
            minMarginPct: 8,
            gstPct: 5,
            stock: 64,
            durationLabel: "",
            source: "TallyPrime",
            imageUrl: makeThumb("#0f766e", "#115e59", "🔩", "HDW-102 · 5% GST"),
            notes: "SS-304 hydraulic soft-close hinges suitable for modular kitchens.",
        },
        {
            id: "bp-3",
            itemType: "product",
            productId: "PWR-201",
            name: "Heavy-Duty 18V Cordless Hammer Drill",
            category: "Power Tools",
            hsn: "8467",
            unit: "Nos",
            costPrice: 3000,
            marginPct: 20,
            minMarginPct: 10,
            gstPct: 18,
            stock: 14,
            durationLabel: "",
            source: "TallyPrime",
            imageUrl: makeThumb("#4338ca", "#1e1b4b", "🛠️", "PWR-201 · 18% GST"),
            notes: "Brushless motor with 2 lithium-ion batteries, fast charger & carry case.",
        },
        {
            id: "bp-4",
            itemType: "product",
            productId: "PWR-202",
            name: "850W Industrial Angle Grinder (4-Inch)",
            category: "Power Tools",
            hsn: "8467",
            unit: "Nos",
            costPrice: 2500,
            marginPct: 8,
            minMarginPct: 5,
            gstPct: 18,
            stock: 19,
            durationLabel: "",
            source: "Zoho Books",
            imageUrl: makeThumb("#b45309", "#78350f", "⚙️", "PWR-202 · 18% GST"),
            notes: "High-torque copper armature grinder with safety wheel guard.",
        },
    ],
    customers: [
        { id: "cust-1", name: "Ramesh Kulkarni", phone: "9822011456", gstin: "27AAJCK3920M1Z4", city: "Pune" },
        { id: "cust-2", name: "Neha Deshmukh (Studio Nest)", phone: "9811456723", gstin: "27BBFDS8812N1Z1", city: "Pune" },
        { id: "cust-3", name: "Imran Shaikh", phone: "9765400219", gstin: "", city: "Pimpri" },
    ],
    jobs: [
        {
            id: "job-101",
            jobNumber: "JOB-2601",
            customerName: "Ramesh Kulkarni",
            customerPhone: "9822011456",
            jobType: "Repair",
            itemTitle: "Bosch 18V Hammer Drill — Armature Repair",
            stage: "ready_pickup",
            estimatedAmount: 1450,
            advancePaid: 500,
            expectedDate: "2026-12-12",
            readyAt: "2026-12-12T11:00:00+05:30",
            notes: "Tested under full load. Ready at service counter #2 (uncollected 3 days).",
            createdAt: "2026-12-10T10:15:00+05:30",
        },
        {
            id: "job-102",
            jobNumber: "ORD-2602",
            customerName: "Neha Deshmukh (Studio Nest)",
            customerPhone: "9811456723",
            jobType: "Custom Order",
            itemTitle: "24x Satin Brass Door Locks + 12x Hinge Sets",
            stage: "in_progress",
            estimatedAmount: 33500,
            advancePaid: 10000,
            expectedDate: "2026-12-17",
            notes: "Dispatch to Kothrud site once remaining 6 locks arrive.",
            createdAt: "2026-12-14T11:30:00+05:30",
        },
    ],
};

// ============================================================
// PRESET 2: TRAVEL & UMRAH SERVICES AGENCY
// ============================================================

export const SERVICE_PRESET = {
    mode: "service",
    profile: {
        showroomName: "Al-Noor Umrah & Travel Services",
        gstin: "36AABCN8841D1Z2",
        state: "Telangana",
        phone: "+91 92813 07982",
        address: "Office 204, Tolichowki Main Road, Hyderabad",
        invoicePrefix: "ALN-26",
        minMarginAlertPct: 6,
    },
    products: [
        {
            id: "srv-1",
            itemType: "service",
            productId: "UMR-ECO15",
            name: "15-Day Economy Umrah Package (Direct Flight)",
            category: "Umrah Packages",
            hsn: "9985",
            unit: "Person",
            costPrice: 78000,
            marginPct: 10,
            minMarginPct: 6,
            gstPct: 5,
            stock: 22,
            durationLabel: "15 Days · Makkah & Madinah",
            source: "Package Sheet",
            imageUrl: makeThumb("#065f46", "#064e3b", "🕋", "15-Day Economy · 5% GST"),
            notes: "Return flights, Umrah visa, 3-star hotel with shuttle, buffet meals & Ziyarat.",
        },
        {
            id: "srv-2",
            itemType: "service",
            productId: "UMR-DLX14",
            name: "14-Day 5-Star Deluxe Umrah (Near Haram)",
            category: "Umrah Packages",
            hsn: "9985",
            unit: "Person",
            costPrice: 125000,
            marginPct: 12,
            minMarginPct: 7,
            gstPct: 5,
            stock: 12,
            durationLabel: "14 Days · 5-Star Walkable",
            source: "Package Sheet",
            imageUrl: makeThumb("#1d4ed8", "#1e3a8a", "✈️", "5-Star Deluxe · 5% GST"),
            notes: "5-star hotels steps from Haram & Masjid-e-Nabawi, private AC coach & full board.",
        },
        {
            id: "srv-3",
            itemType: "service",
            productId: "VSA-301",
            name: "Saudi Umrah Visa + Travel Insurance",
            category: "Visa Services",
            hsn: "9985",
            unit: "Person",
            costPrice: 12500,
            marginPct: 15,
            minMarginPct: 8,
            gstPct: 18,
            stock: 50,
            durationLabel: "Approval in 48–72 hrs",
            source: "Manual",
            imageUrl: makeThumb("#4338ca", "#312e81", "🛂", "Visa + Insurance · 18% GST"),
            notes: "Fast Umrah e-Visa processing with mandatory medical & travel insurance.",
        },
        {
            id: "srv-4",
            itemType: "service",
            productId: "ZIY-401",
            name: "Private Family Ziyarat & Airport Transfer (GMC)",
            category: "Add-On Services",
            hsn: "9964",
            unit: "Family",
            costPrice: 18000,
            marginPct: 20,
            minMarginPct: 10,
            gstPct: 5,
            stock: 10,
            durationLabel: "Jeddah ↔ Makkah ↔ Madinah",
            source: "Manual",
            imageUrl: makeThumb("#0f766e", "#134e4a", "🚐", "Private Ziyarat · 5% GST"),
            notes: "Chauffeur-driven private AC GMC Yukon for full Makkah & Madinah Ziyarat.",
        },
    ],
    customers: [
        { id: "tc-1", name: "Mohammed Tariq (Family of 4)", phone: "9849012345", gstin: "", city: "Hyderabad" },
        { id: "tc-2", name: "Farzana Begum", phone: "9701122334", gstin: "", city: "Secunderabad" },
        { id: "tc-3", name: "Salman Ahmed", phone: "9885544332", gstin: "", city: "Hyderabad" },
    ],
    jobs: [
        {
            id: "tjob-1",
            jobNumber: "UMR-2601",
            customerName: "Mohammed Tariq (Family of 4)",
            customerPhone: "9849012345",
            jobType: "Umrah Package",
            itemTitle: "4x 15-Day Economy Umrah · Jan 2027 Batch",
            stage: "ready_pickup",
            estimatedAmount: 360360,
            advancePaid: 200000,
            expectedDate: "2027-01-10",
            readyAt: "2026-12-12T10:00:00+05:30",
            notes: "All 4 Umrah Visas approved & Saudia tickets issued. Ready for passport kit handover.",
            createdAt: "2026-12-10T11:00:00+05:30",
        },
        {
            id: "tjob-2",
            jobNumber: "UMR-2602",
            customerName: "Farzana Begum",
            customerPhone: "9701122334",
            jobType: "Umrah Package",
            itemTitle: "2x 14-Day 5-Star Deluxe Umrah · Ramadan Pre-Booking",
            stage: "in_progress",
            estimatedAmount: 294000,
            advancePaid: 100000,
            expectedDate: "2027-02-15",
            notes: "Passports collected. Visa submission in progress.",
            createdAt: "2026-12-14T14:20:00+05:30",
        },
        {
            id: "tjob-3",
            jobNumber: "VSA-2603",
            customerName: "Salman Ahmed",
            customerPhone: "9885544332",
            jobType: "Visa & Ticket",
            itemTitle: "2x Saudi Umrah Visa + Return Flight Quote",
            stage: "received",
            estimatedAmount: 96000,
            advancePaid: 20000,
            expectedDate: "2026-12-22",
            notes: "Waiting for passport front/back copy on WhatsApp.",
            createdAt: "2026-12-15T09:15:00+05:30",
        },
    ],
};

// ============================================================
// PRESET 3: HYBRID (PRODUCTS + SERVICES COMBINED)
// ============================================================

export const HYBRID_PRESET = {
    mode: "hybrid",
    profile: {
        showroomName: "ORVA Universal Business Pro",
        gstin: "27AABCO9012K1Z5",
        state: "Maharashtra",
        phone: "+91 92813 07982",
        address: "Main Commercial Plaza, India",
        invoicePrefix: "ORV-26",
        minMarginAlertPct: 7,
    },
    products: [
        PRODUCT_PRESET.products[0],
        PRODUCT_PRESET.products[2],
        SERVICE_PRESET.products[0],
        SERVICE_PRESET.products[2],
    ],
    customers: [
        PRODUCT_PRESET.customers[0],
        SERVICE_PRESET.customers[0],
        PRODUCT_PRESET.customers[1],
    ],
    jobs: [
        SERVICE_PRESET.jobs[0],
        PRODUCT_PRESET.jobs[0],
        SERVICE_PRESET.jobs[1],
    ],
};

export function buildPresetState(modeId = "service") {
    const preset = modeId === "product" ? PRODUCT_PRESET : modeId === "hybrid" ? HYBRID_PRESET : SERVICE_PRESET;
    const starterCart = preset.products.slice(0, Math.min(4, preset.products.length)).map((p) => ({
        productRefId: p.id,
        itemType: p.itemType || "product",
        productId: p.productId,
        name: p.name,
        category: p.category,
        hsn: p.hsn,
        unit: p.unit,
        qty: 1,
        costPrice: p.costPrice,
        marginPct: p.marginPct,
        minMarginPct: p.minMarginPct ?? 5,
        gstPct: p.gstPct,
        discountAmount: 0,
    }));
    const totals = calculateInvoiceTotals(starterCart, { supplyType: "intra_state" });
    const firstCust = preset.customers[0];
    const sampleAdvance = Math.round(totals.grandTotal * 0.45);
    const demoInvoice = {
        id: `inv-demo-${modeId}`,
        docType: "tax_invoice",
        invoiceNumber: `${preset.profile.invoicePrefix}-INV-0001`,
        date: "2026-12-08",
        dueDate: "2026-12-12",
        validUntil: "",
        customerName: firstCust.name,
        customerPhone: firstCust.phone,
        customerGstin: firstCust.gstin || "",
        supplyType: "intra_state",
        advancePaid: sampleAdvance,
        balanceDue: round2(Math.max(0, totals.grandTotal - sampleAdvance)),
        ...totals,
        createdAt: "2026-12-08T10:10:00+05:30",
    };

    const secondCust = preset.customers[1] || firstCust;
    const quoteTotals = calculateInvoiceTotals(starterCart.slice(0, 2), { supplyType: "intra_state" });
    const demoQuotation = {
        id: `qtn-demo-${modeId}`,
        docType: "quotation",
        invoiceNumber: `${preset.profile.invoicePrefix}-QTN-0002`,
        date: "2026-12-15",
        dueDate: "",
        validUntil: "2026-12-22",
        customerName: secondCust.name,
        customerPhone: secondCust.phone,
        customerGstin: secondCust.gstin || "",
        supplyType: "intra_state",
        advancePaid: 0,
        balanceDue: quoteTotals.grandTotal,
        ...quoteTotals,
        createdAt: "2026-12-15T09:00:00+05:30",
    };

    return {
        mode: preset.mode,
        profile: preset.profile,
        products: preset.products,
        customers: preset.customers,
        invoices: [demoInvoice, demoQuotation],
        jobs: preset.jobs,
        messages: [
            {
                id: `msg-demo-${modeId}`,
                createdAt: "2026-12-15T08:05:00+05:30",
                customerName: preset.jobs[0].customerName,
                customerPhone: preset.jobs[0].customerPhone,
                trigger: `${getModeConfig(preset.mode).stages[2].shortLabel} · ${preset.jobs[0].jobNumber}`,
                status: "ready",
                body: buildCustomerStatusMessage({ job: preset.jobs[0], profile: preset.profile, mode: preset.mode }),
            },
        ],
    };
}

export function round2(value) {
    const n = Number(value || 0);
    if (!Number.isFinite(n)) return 0;
    return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function calculateProductPricing(product = {}) {
    const costPrice = Math.max(0, Number(product.costPrice || 0));
    const marginPct = Math.max(0, Number(product.marginPct || 0));
    const gstPct = Math.max(0, Number(product.gstPct || 0));

    const profitPerUnit = round2((costPrice * marginPct) / 100);
    const sellingPriceExclGst = round2(costPrice + profitPerUnit);
    const gstPerUnit = round2((sellingPriceExclGst * gstPct) / 100);
    const customerPriceInclGst = round2(sellingPriceExclGst + gstPerUnit);

    return {
        costPrice,
        marginPct,
        gstPct,
        profitPerUnit,
        sellingPriceExclGst,
        gstPerUnit,
        customerPriceInclGst,
    };
}

export function calculateInvoiceLine(item = {}) {
    const qty = Math.max(1, Number(item.qty || 1));
    const costPrice = Math.max(0, Number(item.costPrice || 0));
    const marginPct = Math.max(0, Number(item.marginPct || 0));
    const gstPct = Math.max(0, Number(item.gstPct || 0));
    const discountAmount = Math.max(0, Number(item.discountAmount || 0));
    const minMarginPct = Math.max(0, Number(item.minMarginPct ?? 5));

    const baseSellingUnit = round2(costPrice * (1 + marginPct / 100));
    const baseTaxableTotal = round2(baseSellingUnit * qty);
    const safeDiscount = Math.min(baseTaxableTotal, discountAmount);
    const taxableValue = round2(baseTaxableTotal - safeDiscount);
    const effectiveUnitRate = round2(taxableValue / qty);

    const totalCost = round2(costPrice * qty);
    const profitAmount = round2(taxableValue - totalCost);
    const effectiveMarginPct = totalCost > 0 ? round2((profitAmount / totalCost) * 100) : 0;
    const gstAmount = round2((taxableValue * gstPct) / 100);
    const lineTotalInclGst = round2(taxableValue + gstAmount);
    const belowMinMargin = effectiveMarginPct < minMarginPct;

    return {
        ...item,
        qty,
        costPrice,
        marginPct,
        gstPct,
        discountAmount: safeDiscount,
        baseSellingUnit,
        effectiveUnitRate,
        totalCost,
        taxableValue,
        profitAmount,
        effectiveMarginPct,
        gstAmount,
        cgstAmount: round2(gstAmount / 2),
        sgstAmount: round2(gstAmount / 2),
        igstAmount: gstAmount,
        lineTotalInclGst,
        belowMinMargin,
    };
}

export function makeCartVariantKey(item = {}) {
    const ref = String(item.productRefId || item.id || item.productId || "");
    const cost = round2(item.costPrice || 0);
    const margin = round2(item.marginPct || 0);
    const gst = round2(item.gstPct || 0);
    return `${ref}|c:${cost}|m:${margin}|g:${gst}`;
}

export function annotateVariantLines(lines = []) {
    const countByRef = new Map();
    for (const line of lines) {
        const key = String(line.productRefId || line.productId || line.name || "");
        countByRef.set(key, (countByRef.get(key) || 0) + 1);
    }
    const seenByRef = new Map();
    return lines.map((line) => {
        const key = String(line.productRefId || line.productId || line.name || "");
        const totalVariants = countByRef.get(key) || 1;
        const variantNumber = (seenByRef.get(key) || 0) + 1;
        seenByRef.set(key, variantNumber);
        const isMultiVariant = totalVariants > 1;
        return {
            ...line,
            isMultiVariant,
            variantNumber,
            totalVariants,
            ownerVariantSummary: isMultiVariant
                ? `Entry ${variantNumber} of ${totalVariants} · Cost ${formatINR(line.costPrice)} · ${line.marginPct}% Margin · ${line.gstPct}% GST`
                : "",
            customerVariantSummary: isMultiVariant
                ? `Entry ${variantNumber} · Rate ${formatINR(line.effectiveUnitRate)} · ${line.gstPct}% GST`
                : "",
        };
    });
}

export function calculateInvoiceTotals(rawItems = [], { supplyType = "intra_state" } = {}) {
    const lines = annotateVariantLines((rawItems || []).map((item) => calculateInvoiceLine(item)));
    const totalCost = round2(lines.reduce((sum, l) => sum + l.totalCost, 0));
    const taxableSubtotal = round2(lines.reduce((sum, l) => sum + l.taxableValue, 0));
    const totalDiscount = round2(lines.reduce((sum, l) => sum + l.discountAmount, 0));
    const totalProfit = round2(lines.reduce((sum, l) => sum + l.profitAmount, 0));
    const totalGst = round2(lines.reduce((sum, l) => sum + l.gstAmount, 0));
    const grandTotal = round2(taxableSubtotal + totalGst);

    const markupPct = totalCost > 0 ? round2((totalProfit / totalCost) * 100) : 0;
    const salesMarginPct = taxableSubtotal > 0 ? round2((totalProfit / taxableSubtotal) * 100) : 0;

    const slabMap = new Map();
    for (const line of lines) {
        const rate = Number(line.gstPct || 0);
        const existing = slabMap.get(rate) || { gstPct: rate, taxableValue: 0, gstAmount: 0, cgstAmount: 0, sgstAmount: 0, igstAmount: 0, itemCount: 0 };
        existing.taxableValue = round2(existing.taxableValue + line.taxableValue);
        existing.gstAmount = round2(existing.gstAmount + line.gstAmount);
        existing.cgstAmount = round2(existing.gstAmount / 2);
        existing.sgstAmount = round2(existing.gstAmount - existing.cgstAmount);
        existing.igstAmount = existing.gstAmount;
        existing.itemCount += 1;
        slabMap.set(rate, existing);
    }
    const gstSlabs = [...slabMap.values()].sort((a, b) => a.gstPct - b.gstPct);

    return {
        supplyType,
        lines,
        totalCost,
        taxableSubtotal,
        totalDiscount,
        totalProfit,
        markupPct,
        salesMarginPct,
        totalGst,
        grandTotal,
        gstSlabs,
        hasMarginWarning: lines.some((l) => l.belowMinMargin),
    };
}

export function buildCustomerStatusMessage({ job, profile = PRODUCT_PRESET.profile, mode = "hybrid", stageOverride = null, reminderType = null } = {}) {
    const stage = stageOverride || job.stage;
    const balance = Math.max(0, Number(job.estimatedAmount || 0) - Number(job.advancePaid || 0));
    const biz = profile.showroomName || "ORVA Business";
    const phone = profile.phone || "";
    const isService = mode === "service" || /umrah|visa|tour|booking|package|service/i.test(String(job.jobType || ""));

    if (reminderType === "payment_followup") {
        return [
            `Hello ${job.customerName},`,
            `Friendly follow-up from *${biz}* regarding your ${job.jobType} *${job.itemTitle}* (${job.jobNumber}).`,
            `Total: ${formatINR(job.estimatedAmount)} | Paid: ${formatINR(job.advancePaid)} | *Balance Due: ${formatINR(balance)}*`,
            phone ? `Please reply here or call ${phone} for payment / confirmation details.` : `Please reply here to complete the balance.`,
        ].join("\n\n");
    }

    if (reminderType === "uncollected_followup") {
        const daysWaiting = getUncollectedDays(job);
        return [
            `Hello ${job.customerName},`,
            isService
                ? `Gentle reminder from *${biz}* — your confirmed booking documents / kit for *${job.itemTitle}* (${job.jobNumber}) have been waiting for collection${daysWaiting > 0 ? ` for ${daysWaiting} days` : ""}.`
                : `Gentle reminder from *${biz}* — your serviced machine / item *${job.itemTitle}* (${job.jobNumber}) has been ready for pickup${daysWaiting > 0 ? ` for ${daysWaiting} days` : ""} and has not been collected yet.`,
            balance > 0 ? `Balance payable at collection: *${formatINR(balance)}*` : "Payment status: Paid in full ✅",
            phone ? `Please visit our center or call ${phone} to arrange pickup.` : "Please visit our center to collect your item at your convenience.",
        ].join("\n\n");
    }

    if (reminderType === "pickup_followup") {
        return [
            `Hello ${job.customerName},`,
            isService
                ? `Friendly reminder from *${biz}* — your booking *${job.itemTitle}* (${job.jobNumber}) is confirmed and your documents / tickets are ready!`
                : `Friendly reminder from *${biz}* — your ${job.jobType.toLowerCase()} *${job.itemTitle}* (${job.jobNumber}) is ready for pickup!`,
            balance > 0 ? `Balance payable: *${formatINR(balance)}*` : "Payment status: Paid in full ✅",
            phone ? `Reply here or call ${phone} whenever convenient.` : "Reply here whenever convenient.",
        ].join("\n\n");
    }

    if (stage === "ready_pickup") {
        return [
            `Hello ${job.customerName} ✅`,
            isService
                ? `Great news from *${biz}*! Your *${job.itemTitle}* (${job.jobNumber}) is now *CONFIRMED & READY* (documents / tickets prepared).`
                : `Great news from *${biz}*! Your ${job.jobType.toLowerCase()} *${job.itemTitle}* (${job.jobNumber}) is now *READY FOR PICKUP*.`,
            balance > 0
                ? `Total: ${formatINR(job.estimatedAmount)} | Paid: ${formatINR(job.advancePaid)} | *Balance Due: ${formatINR(balance)}*`
                : `Status: Fully Paid (${formatINR(job.estimatedAmount)}).`,
            `📍 ${profile.address || biz}${phone ? `\n📞 ${phone}` : ""}`,
        ].join("\n\n");
    }

    if (stage === "in_progress") {
        return [
            `Hello ${job.customerName},`,
            isService
                ? `Update from *${biz}*: Your *${job.itemTitle}* (${job.jobNumber}) is currently *In Processing* (visa / booking work underway).`
                : `Update from *${biz}*: Work is currently *In Progress* on your ${job.jobType.toLowerCase()} *${job.itemTitle}* (${job.jobNumber}).`,
            job.expectedDate ? `Expected date: *${job.expectedDate}*. We will update you here right away once ready!` : "We will update you here right away once ready!",
        ].join("\n\n");
    }

    if (stage === "delivered") {
        return [
            `Hello ${job.customerName} 🙏`,
            isService
                ? `Thank you for choosing *${biz}*! Your *${job.itemTitle}* (${job.jobNumber}) is marked *Completed*. Wishing you a smooth & blessed experience!`
                : `Thank you for visiting *${biz}*! Your ${job.jobType.toLowerCase()} *${job.itemTitle}* (${job.jobNumber}) has been *Delivered*.`,
            `Reply on this WhatsApp anytime you need assistance or future bookings/orders.`,
        ].join("\n\n");
    }

    return [
        `Hello ${job.customerName} ✅`,
        `Your ${job.jobType} has been logged with *${biz}*.`,
        `Ref: *${job.jobNumber}*\nDetails: ${job.itemTitle}\nAmount: ${formatINR(job.estimatedAmount)}${job.advancePaid > 0 ? ` (Advance Received: ${formatINR(job.advancePaid)})` : ""}`,
        `We will keep you updated right here on WhatsApp at every step!`,
    ].join("\n\n");
}

export function buildOverdueInvoiceWhatsAppText(invoice, profile = PRODUCT_PRESET.profile) {
    const docCfg = getDocTypeConfig(invoice.docType);
    const { daysOverdue } = isInvoiceOverdue(invoice);
    const phone = profile.phone || "";
    return [
        `Hello ${invoice.customerName},`,
        `Polite payment reminder from *${profile.showroomName}* regarding your ${docCfg.label} *${invoice.invoiceNumber}* (dated ${invoice.date}).`,
        `Total Amount: ${formatINR(invoice.grandTotal)}\nPaid: ${formatINR(invoice.advancePaid || 0)}\n*Overdue Balance Due: ${formatINR(invoice.balanceDue)}*${invoice.dueDate ? ` (Due: ${invoice.dueDate}${daysOverdue > 0 ? ` · ${daysOverdue} days overdue` : ""})` : ""}`,
        phone ? `Please clear the pending balance or reply / call ${phone} for UPI / bank details. Thank you!` : `Please reply here for UPI / bank details to clear the pending balance. Thank you!`,
    ].join("\n\n");
}

export function buildInvoiceWhatsAppText(invoice, profile = PRODUCT_PRESET.profile) {
    const docCfg = getDocTypeConfig(invoice.docType);
    const slabLines = (invoice.gstSlabs || []).map((slab) =>
        invoice.supplyType === "inter_state"
            ? `IGST ${slab.gstPct}%: ${formatINR(slab.igstAmount)}`
            : `GST ${slab.gstPct}% (CGST ${slab.gstPct / 2}% ${formatINR(slab.cgstAmount)} + SGST ${slab.gstPct / 2}% ${formatINR(slab.sgstAmount)})`
    );
    const advance = Number(invoice.advancePaid ?? invoice.grandTotal);
    const balance = round2(Math.max(0, Number(invoice.grandTotal || 0) - advance));
    const isEstimateOrQuote = invoice.docType === "estimate" || invoice.docType === "quotation";

    return [
        `*${docCfg.heading} — ${profile.showroomName}*`,
        profile.gstin ? `GSTIN: ${profile.gstin}` : "",
        `${docCfg.shortLabel} No: *${invoice.invoiceNumber}* | Date: ${invoice.date}${invoice.validUntil ? ` | Valid Until: ${invoice.validUntil}` : ""}`,
        `Client: ${invoice.customerName}`,
        "",
        ...(invoice.lines || []).map(
            (line, i) => `${i + 1}. ${line.name}${line.isMultiVariant ? ` [Entry ${line.variantNumber}: Rate ${formatINR(line.effectiveUnitRate)}, ${line.gstPct}% GST]` : ""} (x${line.qty}) — ${formatINR(line.taxableValue)} + ${line.gstPct}% GST = *${formatINR(line.lineTotalInclGst)}*`
        ),
        "",
        `Subtotal: ${formatINR(invoice.taxableSubtotal)}`,
        ...slabLines,
        `*Grand Total: ${formatINR(invoice.grandTotal)}*`,
        isEstimateOrQuote
            ? "Reply YES on WhatsApp to confirm this quote and proceed!"
            : balance > 0
                ? `Paid / Advance: ${formatINR(advance)} | *Balance Due: ${formatINR(balance)}*${invoice.dueDate ? ` (Due by ${invoice.dueDate})` : ""}`
                : `Status: Paid in Full ✅`,
        "",
        `Thank you for choosing ${profile.showroomName}!`,
    ].filter((line) => line !== undefined && line !== null).join("\n");
}

export function buildWhatsAppLink(phone = "", text = "") {
    const digits = String(phone || "").replace(/\D/g, "");
    const normalized = digits.length === 10 ? `91${digits}` : digits;
    if (!normalized) return `https://wa.me/?text=${encodeURIComponent(text)}`;
    return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

// ============================================================
// TALLYPRIME XML & ZOHO BOOKS / EXCEL CSV IMPORT + EXPORT
// ============================================================

function decodeXml(value = "") {
    return String(value || "")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .trim();
}

function escapeXml(value = "") {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

function parseNumberFromString(value = "", fallback = 0) {
    const match = String(value || "").replace(/,/g, "").match(/-?\d+(\.\d+)?/);
    if (!match) return fallback;
    const n = Number(match[0]);
    return Number.isFinite(n) ? n : fallback;
}

export function parseTallyStockXml(xmlText = "") {
    const items = [];
    const blockRegex = /<STOCKITEM\b[^>]*>([\s\S]*?)<\/STOCKITEM>/gi;
    let match;
    let idx = 1;

    while ((match = blockRegex.exec(xmlText)) !== null) {
        const fullBlock = match[0];
        const inner = match[1];
        const nameAttr = fullBlock.match(/NAME="([^"]+)"/i)?.[1];
        const nameTag = inner.match(/<NAME[^>]*>([^<]+)<\/NAME>/i)?.[1];
        const name = decodeXml(nameAttr || nameTag || "");
        if (!name) continue;

        const category = decodeXml(inner.match(/<PARENT[^>]*>([^<]+)<\/PARENT>/i)?.[1] || "General");
        const unit = decodeXml(inner.match(/<BASEUNITS[^>]*>([^<]+)<\/BASEUNITS>/i)?.[1] || "Nos");
        const sku = decodeXml(inner.match(/<PARTNO[^>]*>([^<]+)<\/PARTNO>/i)?.[1] || `TLY-${String(idx).padStart(3, "0")}`);
        const hsn = decodeXml(inner.match(/<HSNCODE[^>]*>([^<]+)<\/HSNCODE>/i)?.[1] || "8301");
        const costRaw = inner.match(/<OPENINGRATE[^>]*>([^<]+)<\/OPENINGRATE>/i)?.[1]
            || inner.match(/<STANDARDCOST[^>]*>([^<]+)<\/STANDARDCOST>/i)?.[1]
            || "0";
        const stockRaw = inner.match(/<OPENINGBALANCE[^>]*>([^<]+)<\/OPENINGBALANCE>/i)?.[1] || "10";
        const gstRaw = inner.match(/<IGSTRATE[^>]*>([^<]+)<\/IGSTRATE>/i)?.[1]
            || inner.match(/<GSTRATE[^>]*>([^<]+)<\/GSTRATE>/i)?.[1]
            || "18";
        const marginRaw = inner.match(/<ORVAMARGIN[^>]*>([^<]+)<\/ORVAMARGIN>/i)?.[1] || "15";

        const costPrice = Math.max(0, parseNumberFromString(costRaw, 500));
        const stock = Math.max(0, Math.round(parseNumberFromString(stockRaw, 10)));
        const gstPct = GST_SLABS.includes(parseNumberFromString(gstRaw, 18)) ? parseNumberFromString(gstRaw, 18) : 18;
        const marginPct = Math.max(0, parseNumberFromString(marginRaw, 15));

        items.push({
            id: `tally-${Date.now()}-${idx}`,
            itemType: "product",
            productId: sku,
            name,
            category,
            hsn,
            unit,
            costPrice,
            marginPct,
            minMarginPct: Math.max(5, Math.floor(marginPct / 2)),
            gstPct,
            stock,
            durationLabel: "",
            source: "TallyPrime",
            imageUrl: makeThumb("#1d4ed8", "#0f172a", "📦", `${sku} · ${gstPct}% GST`),
            notes: `Imported from TallyPrime (${category}).`,
        });
        idx += 1;
    }

    return items;
}

function splitCsvLine(line = "") {
    const out = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
        const ch = line[i];
        if (ch === '"' && line[i + 1] === '"') {
            current += '"';
            i += 1;
        } else if (ch === '"') {
            inQuotes = !inQuotes;
        } else if (ch === "," && !inQuotes) {
            out.push(current.trim());
            current = "";
        } else {
            current += ch;
        }
    }
    out.push(current.trim());
    return out;
}

export function parseInventoryCsv(csvText = "", sourceLabel = "Excel / CSV") {
    const lines = String(csvText || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) return [];

    const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ""));
    const findCol = (...candidates) => headers.findIndex((h) => candidates.some((c) => h.includes(c)));

    const colSku = findCol("productid", "sku", "code", "partno", "itemid");
    const colName = findCol("name", "product", "package", "service", "item", "title");
    const colType = findCol("kind", "itemtype", "type");
    const colCat = findCol("category", "group");
    const colHsn = findCol("hsn", "sac");
    const colCost = findCol("cost", "purchase", "base", "rate", "price");
    const colMargin = findCol("margin", "profit", "markup", "commission");
    const colGst = findCol("gst", "tax");
    const colStock = findCol("stock", "seats", "qty", "quantity");
    const colUnit = findCol("unit", "uom");

    const parsed = [];
    for (let r = 1; r < lines.length; r += 1) {
        const cols = splitCsvLine(lines[r]);
        const name = (colName >= 0 ? cols[colName] : cols[1] || cols[0] || "").trim();
        if (!name) continue;
        const sku = (colSku >= 0 && cols[colSku]) ? cols[colSku] : `IMP-${String(r).padStart(3, "0")}`;
        const rawType = (colType >= 0 && cols[colType]) ? cols[colType].toLowerCase() : "";
        const itemType = rawType.includes("service") || rawType.includes("package") || /umrah|visa|tour|package/i.test(name) ? "service" : "product";
        const category = (colCat >= 0 && cols[colCat]) ? cols[colCat] : (itemType === "service" ? "Services" : "General");
        const hsn = (colHsn >= 0 && cols[colHsn]) ? cols[colHsn] : (itemType === "service" ? "9985" : "8301");
        const costPrice = Math.max(0, parseNumberFromString(colCost >= 0 ? cols[colCost] : "500", 500));
        const marginPct = Math.max(0, parseNumberFromString(colMargin >= 0 ? cols[colMargin] : "15", 15));
        const gstRaw = parseNumberFromString(colGst >= 0 ? cols[colGst] : "18", 18);
        const gstPct = GST_SLABS.includes(gstRaw) ? gstRaw : 18;
        const stock = Math.max(0, Math.round(parseNumberFromString(colStock >= 0 ? cols[colStock] : "10", 10)));
        const unit = (colUnit >= 0 && cols[colUnit]) ? cols[colUnit] : (itemType === "service" ? "Person" : "Nos");

        parsed.push({
            id: `csv-${Date.now()}-${r}`,
            itemType,
            productId: sku,
            name,
            category,
            hsn,
            unit,
            costPrice,
            marginPct,
            minMarginPct: Math.max(5, Math.floor(marginPct / 2)),
            gstPct,
            stock,
            durationLabel: itemType === "service" ? "Standard Service" : "",
            source: sourceLabel,
            imageUrl: makeThumb(itemType === "service" ? "#065f46" : "#0f766e", "#1e293b", itemType === "service" ? "✈️" : "🏷️", `${sku} · ${gstPct}% GST`),
            notes: `Imported from ${sourceLabel} (${category}).`,
        });
    }

    return parsed;
}

export function generateTallySalesVoucherXml(invoices = [], profile = PRODUCT_PRESET.profile) {
    const companyName = escapeXml(profile.showroomName || "ORVA Business");
    const voucherBlocks = (invoices || []).map((inv) => {
        const yyyymmdd = String(inv.date || "2026-12-15").replace(/-/g, "");
        const party = escapeXml(inv.customerName || "Cash Customer");
        const ref = escapeXml(inv.invoiceNumber || "INV-001");

        const inventoryEntries = (inv.lines || []).map((line) => `
                        <ALLINVENTORYENTRIES.LIST>
                            <STOCKITEMNAME>${escapeXml(line.name)}</STOCKITEMNAME>
                            <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
                            <RATE>${line.effectiveUnitRate.toFixed(2)}/${escapeXml(line.unit || "Nos")}</RATE>
                            <AMOUNT>${line.taxableValue.toFixed(2)}</AMOUNT>
                            <ACTUALQTY>${line.qty} ${escapeXml(line.unit || "Nos")}</ACTUALQTY>
                            <BILLEDQTY>${line.qty} ${escapeXml(line.unit || "Nos")}</BILLEDQTY>
                            <ACCOUNTINGALLOCATIONS.LIST>
                                <LEDGERNAME>Sales GST ${line.gstPct}%</LEDGERNAME>
                                <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
                                <AMOUNT>${line.taxableValue.toFixed(2)}</AMOUNT>
                            </ACCOUNTINGALLOCATIONS.LIST>
                        </ALLINVENTORYENTRIES.LIST>`).join("");

        const taxEntries = (inv.gstSlabs || []).flatMap((slab) => {
            if (slab.gstAmount <= 0) return [];
            if (inv.supplyType === "inter_state") {
                return [`
                        <LEDGERENTRIES.LIST>
                            <LEDGERNAME>Output IGST ${slab.gstPct}%</LEDGERNAME>
                            <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
                            <AMOUNT>${slab.igstAmount.toFixed(2)}</AMOUNT>
                        </LEDGERENTRIES.LIST>`];
            }
            const halfRate = slab.gstPct / 2;
            return [
                `
                        <LEDGERENTRIES.LIST>
                            <LEDGERNAME>Output CGST ${halfRate}%</LEDGERNAME>
                            <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
                            <AMOUNT>${slab.cgstAmount.toFixed(2)}</AMOUNT>
                        </LEDGERENTRIES.LIST>`,
                `
                        <LEDGERENTRIES.LIST>
                            <LEDGERNAME>Output SGST ${halfRate}%</LEDGERNAME>
                            <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
                            <AMOUNT>${slab.sgstAmount.toFixed(2)}</AMOUNT>
                        </LEDGERENTRIES.LIST>`,
            ];
        }).join("");

        return `
                <TALLYMESSAGE xmlns:UDF="TallyUDF">
                    <VOUCHER VCHTYPE="Sales" ACTION="Create">
                        <DATE>${yyyymmdd}</DATE>
                        <VOUCHERTYPENAME>Sales</VOUCHERTYPENAME>
                        <VOUCHERNUMBER>${ref}</VOUCHERNUMBER>
                        <REFERENCE>${ref}</REFERENCE>
                        <PARTYLEDGERNAME>${party}</PARTYLEDGERNAME>
                        <NARRATION>Generated via ORVA Business Pro | Taxable ${inv.taxableSubtotal} + GST ${inv.totalGst}</NARRATION>
                        <LEDGERENTRIES.LIST>
                            <LEDGERNAME>${party}</LEDGERNAME>
                            <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
                            <AMOUNT>-${inv.grandTotal.toFixed(2)}</AMOUNT>
                        </LEDGERENTRIES.LIST>${inventoryEntries}${taxEntries}
                    </VOUCHER>
                </TALLYMESSAGE>`;
    }).join("");

    return `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
    <HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER>
    <BODY>
        <IMPORTDATA>
            <REQUESTDESC>
                <REPORTNAME>Vouchers</REPORTNAME>
                <STATICVARIABLES><SVCURRENTCOMPANY>${companyName}</SVCURRENTCOMPANY></STATICVARIABLES>
            </REQUESTDESC>
            <REQUESTDATA>${voucherBlocks}
            </REQUESTDATA>
        </IMPORTDATA>
    </BODY>
</ENVELOPE>`;
}

export function generateZohoInvoicesCsv(invoices = []) {
    const headers = [
        "Invoice Number", "Invoice Date", "Customer Name", "Customer GSTIN",
        "Item SKU", "Item Name", "HSN/SAC", "Quantity",
        "Rate (Excl GST)", "Tax Name", "Tax %", "Tax Amount", "Line Total",
    ];
    const rows = [headers.join(",")];
    const esc = (v) => {
        const s = String(v ?? "");
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    for (const inv of invoices || []) {
        for (const line of inv.lines || []) {
            rows.push([
                inv.invoiceNumber, inv.date, inv.customerName, inv.customerGstin || "",
                line.productId, line.name, line.hsn || "", line.qty,
                line.effectiveUnitRate.toFixed(2),
                inv.supplyType === "inter_state" ? `IGST${line.gstPct}` : `GST${line.gstPct}`,
                line.gstPct, line.gstAmount.toFixed(2), line.lineTotalInclGst.toFixed(2),
            ].map(esc).join(","));
        }
    }
    return rows.join("\n");
}

export function sampleTallyStockXml() {
    return `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <BODY><DATA><TALLYMESSAGE>
    <STOCKITEM NAME="Premium SS Main Door Handle (12-Inch)">
      <PARENT>Door Hardware</PARENT><BASEUNITS>Pair</BASEUNITS><PARTNO>TLY-501</PARTNO>
      <HSNCODE>8302</HSNCODE><OPENINGRATE>850/Pair</OPENINGRATE><OPENINGBALANCE>30 Pair</OPENINGBALANCE>
      <IGSTRATE>5</IGSTRATE><ORVAMARGIN>15</ORVAMARGIN>
    </STOCKITEM>
    <STOCKITEM NAME="2000W Heavy Duty Tile Cutter Machine">
      <PARENT>Power Tools</PARENT><BASEUNITS>Nos</BASEUNITS><PARTNO>TLY-502</PARTNO>
      <HSNCODE>8467</HSNCODE><OPENINGRATE>4200/Nos</OPENINGRATE><OPENINGBALANCE>12 Nos</OPENINGBALANCE>
      <IGSTRATE>18</IGSTRATE><ORVAMARGIN>20</ORVAMARGIN>
    </STOCKITEM>
  </TALLYMESSAGE></DATA></BODY>
</ENVELOPE>`;
}

export function sampleServicePackagesCsv() {
    return [
        "Product ID,Package Name,Type,Category,SAC,Base Cost,Margin %,GST %,Seats,Unit",
        "UMR-RAM21,21-Day Ramadan Umrah Package,service,Umrah Packages,9985,145000,10,5,15,Person",
        "UMR-GRP10,10-Day Short Executive Umrah,service,Umrah Packages,9985,92000,12,5,20,Person",
        "TKT-JED01,Hyderabad-Jeddah Group Return Ticket,service,Flights,9964,42000,8,5,30,Person",
    ].join("\n");
}

/**
 * Generates a crisp 1080x1080 branded JPEG product poster in the browser whenever
 * an item (e.g. imported from Tally XML / Excel CSV or a service package) has no photo yet,
 * so business owners can still publish straight to Instagram & Facebook immediately!
 */
export function generateBrandedProductPosterDataUrl(product = {}, profile = {}) {
    if (typeof document === "undefined") return "";
    const calc = calculateProductPricing(product);
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1080;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";

    // Rich dark sapphire-to-indigo background
    const bg = ctx.createLinearGradient(0, 0, 1080, 1080);
    bg.addColorStop(0, "#0b1530");
    bg.addColorStop(0.55, "#153272");
    bg.addColorStop(1, "#0f234c");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1080, 1080);

    // Subtle soft accent glow orbs
    const orb1 = ctx.createRadialGradient(880, 200, 20, 880, 200, 380);
    orb1.addColorStop(0, "rgba(56, 189, 248, 0.30)");
    orb1.addColorStop(1, "rgba(56, 189, 248, 0)");
    ctx.fillStyle = orb1;
    ctx.fillRect(0, 0, 1080, 1080);

    const orb2 = ctx.createRadialGradient(180, 880, 20, 180, 880, 380);
    orb2.addColorStop(0, "rgba(16, 185, 129, 0.24)");
    orb2.addColorStop(1, "rgba(16, 185, 129, 0)");
    ctx.fillStyle = orb2;
    ctx.fillRect(0, 0, 1080, 1080);

    const roundRect = (x, y, w, h, r) => {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    };

    // Inner glass card
    roundRect(68, 68, 944, 944, 44);
    ctx.fillStyle = "rgba(255, 255, 255, 0.07)";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
    ctx.stroke();

    // Top business pill
    const bizName = String(profile.showroomName || "Featured Catalog").trim().toUpperCase().slice(0, 34);
    roundRect(118, 122, 844, 66, 33);
    ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
    ctx.fill();
    ctx.fillStyle = "#93c5fd";
    ctx.font = "800 26px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(bizName, 540, 165);

    // Category pill
    const catLabel = String(product.category || "Available Now").trim().slice(0, 28);
    ctx.fillStyle = "#34d399";
    ctx.font = "800 28px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    ctx.fillText(catLabel.toUpperCase(), 540, 265);

    // Product / Service Title (wrapped up to 3 crisp lines)
    const title = String(product.name || "Featured Item").trim();
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 64px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    const words = title.split(/\s+/);
    const lines = [];
    let current = "";
    for (const w of words) {
        const test = current ? `${current} ${w}` : w;
        if (ctx.measureText(test).width > 820 && current) {
            lines.push(current);
            current = w;
            if (lines.length === 2) break;
        } else {
            current = test;
        }
    }
    if (current && lines.length < 3) lines.push(current);
    const startY = lines.length === 1 ? 430 : lines.length === 2 ? 395 : 365;
    lines.forEach((line, i) => {
        ctx.fillText(line, 540, startY + i * 78);
    });

    // Price Highlight Card
    roundRect(170, 625, 740, 185, 36);
    const priceGrad = ctx.createLinearGradient(170, 625, 910, 810);
    priceGrad.addColorStop(0, "#2563eb");
    priceGrad.addColorStop(1, "#059669");
    ctx.fillStyle = priceGrad;
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.font = "900 76px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    ctx.fillText(formatINR(calc.customerPriceInclGst), 540, 722);

    ctx.fillStyle = "rgba(255,255,255,0.90)";
    ctx.font = "700 26px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    const subPrice = `Incl. ${product.gstPct ?? 18}% GST${product.productId ? `  ·  Code: ${product.productId}` : ""}`;
    ctx.fillText(subPrice, 540, 774);

    // Bottom Order CTA Bar
    const phone = String(profile.phone || "").trim();
    const ctaText = phone ? `DM or WhatsApp to Order: ${phone}` : "DM or Message Us to Order Today";
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.font = "700 28px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    ctx.fillText(ctaText, 540, 915);

    return canvas.toDataURL("image/jpeg", 0.92);
}
