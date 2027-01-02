"use client";

export const PROMPT_THEMES = {
    vibrant_green: {
        id: "vibrant_green",
        label: "Vibrant Flyer (Green & Gold)",
        headerTop: "#0f5132",
        accent1: "#ea580c",
        accent2: "#4d9e2a",
        darkBar: "#0b1320",
        darkBarAccent: "#facc15",
        bannerGrad: ["#22c55e", "#15803d"],
        bannerText: "#fef08a",
        bodyBg: "#0b4f2c",
        pillBg: "#f97316",
        checkBg: "#f97316",
        footerAccent: "#15803d",
        reelPalettes: [
            { bg: ["#fef3c7", "#fde68a"], floor: "#0f766e", ink: "#0f172a", accent: "#ea580c", watermark: "rgba(15,23,42,0.08)" },
            { bg: ["#dbeafe", "#bfdbfe"], floor: "#1d4ed8", ink: "#0f172a", accent: "#2563eb", watermark: "rgba(30,58,138,0.08)" },
            { bg: ["#dcfce7", "#bbf7d0"], floor: "#15803d", ink: "#052e16", accent: "#16a34a", watermark: "rgba(5,46,22,0.08)" },
            { bg: ["#14532d", "#052e16"], floor: "#78350f", ink: "#ffffff", accent: "#facc15", watermark: "rgba(255,255,255,0.08)" },
            { bg: ["#0f172a", "#1e3a8a"], floor: "#0284c7", ink: "#ffffff", accent: "#38bdf8", watermark: "rgba(255,255,255,0.07)" },
        ],
    },
    royal_blue: {
        id: "royal_blue",
        label: "Modern Pro (Royal Blue)",
        headerTop: "#1e3a8a",
        accent1: "#1b4fd8",
        accent2: "#0284c7",
        darkBar: "#0f172a",
        darkBarAccent: "#38bdf8",
        bannerGrad: ["#1b4fd8", "#0284c7"],
        bannerText: "#ffffff",
        bodyBg: "#0f2557",
        pillBg: "#0ea5e9",
        checkBg: "#38bdf8",
        footerAccent: "#1b4fd8",
        reelPalettes: [
            { bg: ["#eff6ff", "#dbeafe"], floor: "#1d4ed8", ink: "#0f172a", accent: "#1b4fd8", watermark: "rgba(27,79,216,0.08)" },
            { bg: ["#ecfeff", "#cffafe"], floor: "#0e7490", ink: "#083344", accent: "#0284c7", watermark: "rgba(8,51,68,0.08)" },
            { bg: ["#eef2ff", "#e0e7ff"], floor: "#4338ca", ink: "#1e1b4b", accent: "#4f46e5", watermark: "rgba(30,27,75,0.08)" },
            { bg: ["#0f172a", "#1e293b"], floor: "#1b4fd8", ink: "#ffffff", accent: "#38bdf8", watermark: "rgba(255,255,255,0.07)" },
            { bg: ["#0c1626", "#1b4fd8"], floor: "#0ea5e9", ink: "#ffffff", accent: "#7dd3fc", watermark: "rgba(255,255,255,0.07)" },
        ],
    },
    warm_gold: {
        id: "warm_gold",
        label: "Premium Festive (Maroon & Gold)",
        headerTop: "#7f1d1d",
        accent1: "#b45309",
        accent2: "#991b1b",
        darkBar: "#1c1917",
        darkBarAccent: "#fbbf24",
        bannerGrad: ["#b45309", "#78350f"],
        bannerText: "#fef3c7",
        bodyBg: "#450a0a",
        pillBg: "#d97706",
        checkBg: "#f59e0b",
        footerAccent: "#991b1b",
        reelPalettes: [
            { bg: ["#fffbeb", "#fef3c7"], floor: "#92400e", ink: "#292524", accent: "#b45309", watermark: "rgba(120,53,15,0.08)" },
            { bg: ["#fff1f2", "#ffe4e6"], floor: "#9f1239", ink: "#4c0519", accent: "#be123c", watermark: "rgba(76,5,25,0.08)" },
            { bg: ["#fefce8", "#fef08a"], floor: "#854d0e", ink: "#1c1917", accent: "#ca8a04", watermark: "rgba(28,25,23,0.08)" },
            { bg: ["#450a0a", "#7f1d1d"], floor: "#b45309", ink: "#ffffff", accent: "#fbbf24", watermark: "rgba(255,255,255,0.07)" },
            { bg: ["#1c1917", "#78350f"], floor: "#d97706", ink: "#ffffff", accent: "#fde68a", watermark: "rgba(255,255,255,0.07)" },
        ],
    },
    clean_minimal: {
        id: "clean_minimal",
        label: "Clean Minimal Studio",
        headerTop: "#0f172a",
        accent1: "#0d9488",
        accent2: "#334155",
        darkBar: "#0f172a",
        darkBarAccent: "#5eead4",
        bannerGrad: ["#0f766e", "#115e59"],
        bannerText: "#ffffff",
        bodyBg: "#1e293b",
        pillBg: "#14b8a6",
        checkBg: "#14b8a6",
        footerAccent: "#0f766e",
        reelPalettes: [
            { bg: ["#f8fafc", "#e2e8f0"], floor: "#0f766e", ink: "#0f172a", accent: "#0d9488", watermark: "rgba(15,23,42,0.07)" },
            { bg: ["#f0fdfa", "#ccfbf1"], floor: "#115e59", ink: "#134e4a", accent: "#0f766e", watermark: "rgba(19,78,74,0.08)" },
            { bg: ["#f1f5f9", "#cbd5e1"], floor: "#334155", ink: "#0f172a", accent: "#0284c7", watermark: "rgba(15,23,42,0.07)" },
            { bg: ["#0f172a", "#1e293b"], floor: "#0f766e", ink: "#ffffff", accent: "#5eead4", watermark: "rgba(255,255,255,0.07)" },
            { bg: ["#042f2e", "#0f172a"], floor: "#14b8a6", ink: "#ffffff", accent: "#5eead4", watermark: "rgba(255,255,255,0.07)" },
        ],
    },
};

function loadImage(src) {
    return new Promise((resolve) => {
        if (!src) return resolve(null);
        const img = new window.Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
    });
}

function roundRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
}

function wrapLines(ctx, text, maxWidth, maxLines = 3) {
    const words = String(text || "").trim().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const lines = [];
    let current = words[0];
    for (let i = 1; i < words.length; i += 1) {
        const candidate = `${current} ${words[i]}`;
        if (ctx.measureText(candidate).width <= maxWidth) {
            current = candidate;
        } else {
            lines.push(current);
            current = words[i];
            if (lines.length >= maxLines - 1) {
                const rest = words.slice(i).join(" ");
                current = rest;
                break;
            }
        }
    }
    if (current) lines.push(current);
    return lines.slice(0, maxLines);
}

export const PROMPT_LAYOUTS = [
    { id: "magazine_hero", label: "Editorial Hero" },
    { id: "bold_split", label: "Bold Split" },
    { id: "modern_cards", label: "Modern Cards" },
    { id: "luxury_dark", label: "Luxury Dark" },
    { id: "classic_ribbon", label: "Classic Flyer" },
];

export function pickFreshLayoutId(excludeId = "") {
    const pool = PROMPT_LAYOUTS.map((l) => l.id).filter((id) => id !== excludeId);
    return pool[Math.floor(Math.random() * pool.length)] || "magazine_hero";
}

function drawCoverImage(ctx, img, x, y, w, h) {
    if (!img) return;
    const sc = Math.max(w / img.width, h / img.height);
    const dw = img.width * sc;
    const dh = img.height * sc;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function drawClientBrandFooter(ctx, W, H, theme, brand, logoImg, { dark = false } = {}) {
    const footerY = 1154;
    ctx.fillStyle = dark ? "#0b1120" : "#ffffff";
    ctx.fillRect(0, footerY, W, H - footerY);
    ctx.fillStyle = theme.footerAccent;
    ctx.fillRect(0, footerY, W, 4);
    ctx.fillRect(0, H - 14, W, 14);

    const logoBoxX = 48;
    const logoBoxY = 1178;
    const logoBoxSize = 132;

    if (logoImg) {
        ctx.save();
        roundRectPath(ctx, logoBoxX, logoBoxY, logoBoxSize, logoBoxSize, 26);
        ctx.fillStyle = dark ? "#1e293b" : "#f8fafc";
        ctx.fill();
        ctx.strokeStyle = dark ? "#334155" : "#e2e8f0";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.clip();
        const sc = Math.min((logoBoxSize - 12) / logoImg.width, (logoBoxSize - 12) / logoImg.height);
        const dw = logoImg.width * sc;
        const dh = logoImg.height * sc;
        ctx.drawImage(logoImg, logoBoxX + (logoBoxSize - dw) / 2, logoBoxY + (logoBoxSize - dh) / 2, dw, dh);
        ctx.restore();
    } else {
        ctx.fillStyle = theme.footerAccent;
        roundRectPath(ctx, logoBoxX, logoBoxY, logoBoxSize, logoBoxSize, 28);
        ctx.fill();
        ctx.textAlign = "center";
        ctx.fillStyle = "#ffffff";
        ctx.font = "900 56px Inter, Arial, sans-serif";
        const initial = String(brand.shopName || "O").trim().charAt(0).toUpperCase() || "O";
        ctx.fillText(initial, logoBoxX + logoBoxSize / 2, logoBoxY + 86);
    }

    ctx.fillStyle = dark ? "rgba(148,163,184,0.35)" : "#cbd5e1";
    ctx.fillRect(212, 1182, 3, 126);

    const textX = 242;
    const businessName = String(brand.shopName || "").trim() || "Your Business Name";
    const contactName = String(brand.contactName || "").trim();
    const phoneText = String(brand.whatsapp || brand.phone || "").trim();
    const isPhoneNumber = /\d{6,}/.test(phoneText);
    const websiteText = String(brand.website || "").trim().replace(/^https?:\/\//i, "");
    const addrText = [brand.address, brand.city].filter(Boolean).join(", ");

    ctx.textAlign = "left";
    ctx.fillStyle = dark ? "#ffffff" : theme.headerTop;
    ctx.font = "900 38px Inter, Arial, sans-serif";
    const bNameLines = wrapLines(ctx, businessName, W - textX - 40, 1);
    ctx.fillText(bNameLines[0] || businessName, textX, 1212);

    let lineY = 1244;
    if (contactName) {
        ctx.fillStyle = dark ? "#cbd5e1" : "#334155";
        ctx.font = "700 22px Inter, Arial, sans-serif";
        ctx.fillText(contactName.slice(0, 44), textX, lineY);
        lineY += 30;
    }

    if (phoneText || websiteText) {
        const contactParts = [
            phoneText ? (isPhoneNumber ? `📞 ${phoneText}` : `✦ ${phoneText}`) : "",
            websiteText ? `🌐 ${websiteText}` : "",
        ].filter(Boolean).join("   ·   ");
        ctx.fillStyle = dark ? "#7dd3fc" : "#0f172a";
        ctx.font = "800 24px Inter, Arial, sans-serif";
        const cLines = wrapLines(ctx, contactParts, W - textX - 36, 1);
        ctx.fillText(cLines[0] || contactParts, textX, lineY);
        lineY += 30;
    } else {
        ctx.fillStyle = dark ? "#94a3b8" : "#64748b";
        ctx.font = "700 21px Inter, Arial, sans-serif";
        ctx.fillText("Add your Handle / WhatsApp / Website in Edit Text", textX, lineY);
        lineY += 30;
    }

    if (addrText) {
        ctx.fillStyle = dark ? "#94a3b8" : "#475569";
        ctx.font = "600 21px Inter, Arial, sans-serif";
        const addrLines = wrapLines(ctx, `📍 ${addrText}`, W - textX - 180, 1);
        ctx.fillText(addrLines[0] || "", textX, Math.min(1320, lineY));
    }

    ctx.save();
    ctx.textAlign = "right";
    ctx.fillStyle = dark ? "rgba(148, 163, 184, 0.72)" : "rgba(100, 116, 139, 0.72)";
    ctx.font = "700 16px Inter, Arial, sans-serif";
    ctx.fillText("@OrvaSoftware", W - 26, H - 22);
    ctx.restore();
}

/**
 * Renders a razor-sharp 1080x1350 branded commercial Poster / Pamphlet PNG
 * supporting 5 genuinely distinct designer layouts so every business gets a fresh design!
 */
export async function renderPamphletToDataUrl(pamphlet, brand = {}, themeId = "vibrant_green", layoutId = "magazine_hero") {
    const theme = PROMPT_THEMES[themeId] || PROMPT_THEMES.vibrant_green;
    const W = 1080;
    const H = 1350;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    const [loadedImgs, logoImg] = await Promise.all([
        Promise.all((pamphlet.images || []).slice(0, 2).map(loadImage)),
        loadImage(brand.logoDataUrl || ""),
    ]);
    const validImgs = loadedImgs.filter(Boolean);
    const allBullets = [
        ...(Array.isArray(pamphlet.leftBullets) ? pamphlet.leftBullets : []),
        ...(Array.isArray(pamphlet.rightBullets) ? pamphlet.rightBullets : []),
    ].filter(Boolean);

    // =========================================================================
    // TEMPLATE 1: EDITORIAL MAGAZINE HERO (Giant Full-Bleed Art + Curved Sheet)
    // =========================================================================
    if (layoutId === "magazine_hero") {
        // Top hero image backdrop
        const heroGrad = ctx.createLinearGradient(0, 0, W, 620);
        heroGrad.addColorStop(0, theme.bodyBg);
        heroGrad.addColorStop(1, theme.darkBar);
        ctx.fillStyle = heroGrad;
        ctx.fillRect(0, 0, W, 640);

        if (validImgs[0]) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(0, 0, W, 620);
            ctx.clip();
            drawCoverImage(ctx, validImgs[0], 0, 0, W, 620);
            const scrim = ctx.createLinearGradient(0, 0, 0, 620);
            scrim.addColorStop(0, "rgba(10,16,30,0.48)");
            scrim.addColorStop(0.55, "rgba(10,16,30,0.18)");
            scrim.addColorStop(1, "rgba(10,16,30,0.78)");
            ctx.fillStyle = scrim;
            ctx.fillRect(0, 0, W, 620);
            ctx.restore();
        }

        // Top floating offer pill
        if (pamphlet.offerBanner) {
            ctx.save();
            roundRectPath(ctx, 56, 44, W - 112, 68, 34);
            ctx.fillStyle = theme.pillBg;
            ctx.shadowColor = "rgba(0,0,0,0.28)";
            ctx.shadowBlur = 20;
            ctx.fill();
            ctx.shadowBlur = 0;
            ctx.textAlign = "center";
            ctx.fillStyle = "#ffffff";
            ctx.font = "900 32px Inter, Arial, sans-serif";
            ctx.fillText(String(pamphlet.offerBanner).toUpperCase().slice(0, 38), W / 2, 89);
            ctx.restore();
        }

        // Overlapping bold hero title on bottom of image
        ctx.textAlign = "left";
        ctx.fillStyle = "#ffffff";
        ctx.font = "900 72px Inter, Arial, sans-serif";
        const heroTitle = wrapLines(ctx, String(pamphlet.topHeadline || "ELEVATE YOUR DAY").toUpperCase(), W - 110, 2);
        heroTitle.forEach((l, i) => ctx.fillText(l, 56, 462 + i * 74));

        // Overlapping sleek white editorial sheet
        ctx.save();
        roundRectPath(ctx, 0, 568, W, 620, 48);
        ctx.fillStyle = "#f8fafc";
        ctx.fill();
        ctx.restore();

        // Accent tagline + subheadline
        ctx.textAlign = "left";
        ctx.fillStyle = theme.accent1;
        ctx.font = "900 38px Inter, Arial, sans-serif";
        const acc = wrapLines(ctx, String(pamphlet.accentHeadline || "").toUpperCase(), W - 112, 1);
        ctx.fillText(acc[0] || "", 56, 636);

        ctx.fillStyle = "#475569";
        ctx.font = "600 26px Inter, Arial, sans-serif";
        const sub = wrapLines(ctx, pamphlet.subheadline || pamphlet.statRight || "", W - 112, 2);
        sub.forEach((l, i) => ctx.fillText(l, 56, 680 + i * 34));

        // 2x2 Feature Cards + optional 2nd thumbnail on right
        const items4 = allBullets.slice(0, 6);
        const cardW = validImgs[1] ? 305 : 468;
        items4.slice(0, 4).forEach((txt, idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const cx = 56 + col * (cardW + 20);
            const cy = 766 + row * 168;
            ctx.save();
            roundRectPath(ctx, cx, cy, cardW, 146, 24);
            ctx.fillStyle = "#ffffff";
            ctx.strokeStyle = "#e2e8f0";
            ctx.lineWidth = 2;
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = theme.checkBg;
            roundRectPath(ctx, cx + 20, cy + 22, 40, 40, 12);
            ctx.fill();
            ctx.textAlign = "center";
            ctx.fillStyle = "#ffffff";
            ctx.font = "900 22px Inter, Arial, sans-serif";
            ctx.fillText("✓", cx + 40, cy + 50);
            ctx.textAlign = "left";
            ctx.fillStyle = "#0f172a";
            ctx.font = "800 24px Inter, Arial, sans-serif";
            const bl = wrapLines(ctx, String(txt), cardW - 40, 2);
            bl.forEach((line, li) => ctx.fillText(line, cx + 20, cy + 94 + li * 30));
            ctx.restore();
        });

        if (validImgs[1]) {
            ctx.save();
            roundRectPath(ctx, 710, 766, 314, 314, 28);
            ctx.fillStyle = "#ffffff";
            ctx.fill();
            ctx.clip();
            drawCoverImage(ctx, validImgs[1], 710, 766, 314, 314);
            ctx.restore();
        }

        drawClientBrandFooter(ctx, W, H, theme, brand, logoImg, { dark: false });
        return canvas.toDataURL("image/png");
    }

    // =========================================================================
    // TEMPLATE 2: BOLD SPLIT AGENCY POSTER (Rich Accent Left + Framed Art Right)
    // =========================================================================
    if (layoutId === "bold_split") {
        const bgGrad = ctx.createLinearGradient(0, 0, W, 1154);
        bgGrad.addColorStop(0, theme.bodyBg);
        bgGrad.addColorStop(1, theme.darkBar);
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, W, H);

        // Decorative glowing diagonal accent shape
        ctx.save();
        ctx.fillStyle = "rgba(255,255,255,0.06)";
        ctx.beginPath();
        ctx.moveTo(W * 0.45, 0);
        ctx.lineTo(W, 0);
        ctx.lineTo(W, 820);
        ctx.lineTo(W * 0.25, 820);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Top Offer Badge
        if (pamphlet.offerBanner) {
            roundRectPath(ctx, 56, 54, Math.min(W - 112, 620), 60, 30);
            ctx.fillStyle = theme.pillBg;
            ctx.fill();
            ctx.textAlign = "left";
            ctx.fillStyle = "#ffffff";
            ctx.font = "900 26px Inter, Arial, sans-serif";
            ctx.fillText(String(pamphlet.offerBanner).toUpperCase().slice(0, 34), 86, 94);
        }

        // Left Bold Typography Column
        ctx.textAlign = "left";
        ctx.fillStyle = "#ffffff";
        ctx.font = "900 68px Inter, Arial, sans-serif";
        const hLines = wrapLines(ctx, String(pamphlet.topHeadline || "STAND OUT").toUpperCase(), 520, 3);
        hLines.forEach((l, i) => ctx.fillText(l, 56, 206 + i * 76));

        ctx.fillStyle = theme.darkBarAccent;
        ctx.font = "800 34px Inter, Arial, sans-serif";
        const aLines = wrapLines(ctx, String(pamphlet.accentHeadline || "").toUpperCase(), 520, 2);
        aLines.forEach((l, i) => ctx.fillText(l, 56, 456 + i * 44));

        ctx.fillStyle = "rgba(241,245,249,0.88)";
        ctx.font = "600 26px Inter, Arial, sans-serif";
        const sLines = wrapLines(ctx, pamphlet.subheadline || pamphlet.statRight || "", 520, 2);
        sLines.forEach((l, i) => ctx.fillText(l, 56, 560 + i * 36));

        // Right Framed Hero Visual Card
        if (validImgs[0]) {
            ctx.save();
            roundRectPath(ctx, 600, 144, 424, 496, 36);
            ctx.fillStyle = "#ffffff";
            ctx.shadowColor = "rgba(0,0,0,0.35)";
            ctx.shadowBlur = 32;
            ctx.fill();
            ctx.shadowBlur = 0;
            ctx.clip();
            drawCoverImage(ctx, validImgs[0], 600, 144, 424, 496);
            ctx.restore();
        }

        // Sleek Highlights Panel across middle-bottom
        roundRectPath(ctx, 56, 686, W - 112, 424, 32);
        ctx.fillStyle = "rgba(255,255,255,0.10)";
        ctx.strokeStyle = "rgba(255,255,255,0.18)";
        ctx.lineWidth = 2;
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = "left";
        ctx.fillStyle = theme.darkBarAccent;
        ctx.font = "900 26px Inter, Arial, sans-serif";
        ctx.fillText(String(pamphlet.leftTitle || "WHAT YOU GET").toUpperCase(), 92, 742);

        allBullets.slice(0, 6).forEach((item, idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const bx = 92 + col * 465;
            const by = 804 + row * 94;
            ctx.fillStyle = theme.checkBg;
            ctx.beginPath();
            ctx.arc(bx + 14, by - 8, 13, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#ffffff";
            ctx.font = "700 26px Inter, Arial, sans-serif";
            const bl = wrapLines(ctx, String(item), 410, 2);
            bl.forEach((l, li) => ctx.fillText(l, bx + 40, by + li * 30));
        });

        drawClientBrandFooter(ctx, W, H, theme, brand, logoImg, { dark: false });
        return canvas.toDataURL("image/png");
    }

    // =========================================================================
    // TEMPLATE 3: MODERN EDITORIAL CARDS (Soft Tinted Canvas + Clean Cards)
    // =========================================================================
    if (layoutId === "modern_cards") {
        ctx.fillStyle = "#f1f5f9";
        ctx.fillRect(0, 0, W, H);

        // Top rounded hero card
        roundRectPath(ctx, 40, 36, W - 80, 310, 36);
        const cardGrad = ctx.createLinearGradient(40, 36, W - 40, 346);
        cardGrad.addColorStop(0, theme.bannerGrad[0]);
        cardGrad.addColorStop(1, theme.bannerGrad[1]);
        ctx.fillStyle = cardGrad;
        ctx.fill();

        ctx.textAlign = "center";
        if (pamphlet.offerBanner) {
            roundRectPath(ctx, W / 2 - 280, 64, 560, 48, 24);
            ctx.fillStyle = "rgba(15,23,42,0.28)";
            ctx.fill();
            ctx.fillStyle = "#fef08a";
            ctx.font = "900 24px Inter, Arial, sans-serif";
            ctx.fillText(String(pamphlet.offerBanner).toUpperCase().slice(0, 36), W / 2, 96);
        }

        ctx.fillStyle = "#ffffff";
        ctx.font = "900 68px Inter, Arial, sans-serif";
        const mtLines = wrapLines(ctx, String(pamphlet.topHeadline || "NEW LAUNCH").toUpperCase(), W - 140, 2);
        mtLines.forEach((l, i) => ctx.fillText(l, W / 2, 184 + i * 70));

        ctx.fillStyle = "rgba(255,255,255,0.92)";
        ctx.font = "700 28px Inter, Arial, sans-serif";
        const msLines = wrapLines(ctx, pamphlet.accentHeadline || pamphlet.subheadline || "", W - 140, 1);
        ctx.fillText(msLines[0] || "", W / 2, 316);

        // Side-by-side visual showcase cards in the middle
        if (validImgs.length >= 2) {
            validImgs.slice(0, 2).forEach((img, idx) => {
                const ix = idx === 0 ? 40 : 554;
                ctx.save();
                roundRectPath(ctx, ix, 374, 486, 360, 32);
                ctx.fillStyle = "#ffffff";
                ctx.fill();
                ctx.clip();
                drawCoverImage(ctx, img, ix, 374, 486, 360);
                ctx.restore();
            });
        } else if (validImgs[0]) {
            ctx.save();
            roundRectPath(ctx, 40, 374, W - 80, 360, 32);
            ctx.fillStyle = "#ffffff";
            ctx.fill();
            ctx.clip();
            drawCoverImage(ctx, validImgs[0], 40, 374, W - 80, 360);
            ctx.restore();
        }

        // Clean White Checklist Card Grid below visuals
        roundRectPath(ctx, 40, 760, W - 80, 366, 34);
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 2;
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = "left";
        ctx.fillStyle = theme.headerTop;
        ctx.font = "900 30px Inter, Arial, sans-serif";
        ctx.fillText(String(pamphlet.leftTitle || "Highlights").toUpperCase(), 76, 816);

        allBullets.slice(0, 6).forEach((item, idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const bx = 76 + col * 474;
            const by = 876 + row * 82;
            roundRectPath(ctx, bx, by - 36, 452, 66, 18);
            ctx.fillStyle = "#f8fafc";
            ctx.fill();
            ctx.fillStyle = theme.checkBg;
            ctx.beginPath();
            ctx.arc(bx + 26, by - 3, 12, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#0f172a";
            ctx.font = "700 24px Inter, Arial, sans-serif";
            const bl = wrapLines(ctx, String(item), 388, 1);
            ctx.fillText(bl[0] || "", bx + 50, by + 5);
        });

        drawClientBrandFooter(ctx, W, H, theme, brand, logoImg, { dark: true });
        return canvas.toDataURL("image/png");
    }

    // =========================================================================
    // TEMPLATE 4: LUXURY DARK SPOTLIGHT (Obsidian + Gold/Cyan Glow)
    // =========================================================================
    if (layoutId === "luxury_dark") {
        const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
        bgGrad.addColorStop(0, "#090f1d");
        bgGrad.addColorStop(1, "#131f38");
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, W, H);

        // Luminous top accent glow
        const glow = ctx.createRadialGradient(W / 2, 420, 40, W / 2, 420, 460);
        glow.addColorStop(0, "rgba(56,189,248,0.22)");
        glow.addColorStop(1, "rgba(56,189,248,0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, W, 900);

        // Outer metallic frame border
        roundRectPath(ctx, 32, 32, W - 64, 1094, 38);
        ctx.strokeStyle = "rgba(250,204,21,0.42)";
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Headline at top
        ctx.textAlign = "center";
        ctx.fillStyle = theme.darkBarAccent;
        ctx.font = "800 26px Inter, Arial, sans-serif";
        ctx.fillText(String(pamphlet.offerBanner || "EXCLUSIVE OFFER").toUpperCase().slice(0, 40), W / 2, 92);

        ctx.fillStyle = "#ffffff";
        ctx.font = "900 70px Inter, Arial, sans-serif";
        const ltLines = wrapLines(ctx, String(pamphlet.topHeadline || "PREMIUM QUALITY").toUpperCase(), W - 120, 2);
        ltLines.forEach((l, i) => ctx.fillText(l, W / 2, 174 + i * 74));

        // Spotlight centered artwork
        if (validImgs[0]) {
            ctx.save();
            roundRectPath(ctx, 180, 286, 720, 460, 36);
            ctx.fillStyle = "#0f172a";
            ctx.strokeStyle = "rgba(250,204,21,0.55)";
            ctx.lineWidth = 3;
            ctx.fill();
            ctx.stroke();
            ctx.clip();
            drawCoverImage(ctx, validImgs[0], 180, 286, 720, 460);
            ctx.restore();
        }

        // Accent subtitle
        ctx.fillStyle = "#e2e8f0";
        ctx.font = "700 30px Inter, Arial, sans-serif";
        const ls = wrapLines(ctx, pamphlet.accentHeadline || pamphlet.subheadline || "", W - 140, 1);
        ctx.fillText(ls[0] || "", W / 2, 804);

        // Sleek 2-column luminous pills
        allBullets.slice(0, 6).forEach((item, idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const bx = 72 + col * 478;
            const by = 846 + row * 82;
            roundRectPath(ctx, bx, by, 456, 66, 20);
            ctx.fillStyle = "rgba(255,255,255,0.08)";
            ctx.strokeStyle = "rgba(255,255,255,0.16)";
            ctx.lineWidth = 1.5;
            ctx.fill();
            ctx.stroke();
            ctx.textAlign = "left";
            ctx.fillStyle = theme.darkBarAccent;
            ctx.font = "900 24px Inter, Arial, sans-serif";
            ctx.fillText("✦", bx + 20, by + 42);
            ctx.fillStyle = "#ffffff";
            ctx.font = "700 24px Inter, Arial, sans-serif";
            const bl = wrapLines(ctx, String(item), 388, 1);
            ctx.fillText(bl[0] || "", bx + 52, by + 42);
        });

        drawClientBrandFooter(ctx, W, H, theme, brand, logoImg, { dark: true });
        return canvas.toDataURL("image/png");
    }

    // =========================================================================
    // TEMPLATE 5: CLASSIC RIBBON FLYER (Original Proven High-Info Commercial Layout)
    // =========================================================================
    // 1. Clean white top header background
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);

    // Subtle top accent bar
    ctx.fillStyle = theme.headerTop;
    ctx.fillRect(0, 0, W, 14);

    // Top Big Headline
    ctx.textAlign = "center";
    ctx.fillStyle = theme.headerTop;
    ctx.font = "900 78px Inter, Arial, sans-serif";
    const topLines = wrapLines(ctx, String(pamphlet.topHeadline || "GROW FASTER").toUpperCase(), W - 90, 1);
    ctx.fillText(topLines[0] || "GROW FASTER", W / 2, 108);

    // Colored Accent Headline
    ctx.fillStyle = theme.accent1;
    ctx.font = "900 46px Inter, Arial, sans-serif";
    const accentLines = wrapLines(ctx, String(pamphlet.accentHeadline || "LOOK GREAT · FEEL GREAT").toUpperCase(), W - 90, 1);
    ctx.fillText(accentLines[0] || "", W / 2, 166);

    // Subheadline with sleek divider hairlines
    ctx.fillStyle = "#334155";
    ctx.font = "600 28px Inter, Arial, sans-serif";
    const subLines = wrapLines(ctx, pamphlet.subheadline || "Start your journey the right way", W - 140, 1);
    ctx.fillText(subLines[0] || "", W / 2, 214);

    // 2. High-Contrast Dark Highlight Strip (2-column problem + promise)
    ctx.fillStyle = theme.darkBar;
    ctx.fillRect(0, 238, W, 114);
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W / 2, 256);
    ctx.lineTo(W / 2, 334);
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 26px Inter, Arial, sans-serif";
    const leftStatLines = wrapLines(ctx, pamphlet.statLeft || "Tired of slow progress?", W / 2 - 64, 2);
    leftStatLines.forEach((l, i) => ctx.fillText(l, W * 0.25, 286 + i * 34));

    ctx.fillStyle = theme.darkBarAccent;
    ctx.font = "800 26px Inter, Arial, sans-serif";
    const rightStatLines = wrapLines(ctx, pamphlet.statRight || "Get guided expert results!", W / 2 - 64, 2);
    rightStatLines.forEach((l, i) => ctx.fillText(l, W * 0.75, 286 + i * 34));

    // 3. Vibrant Offer Banner Ribbon
    const grad = ctx.createLinearGradient(0, 352, W, 486);
    grad.addColorStop(0, theme.bannerGrad[0]);
    grad.addColorStop(1, theme.bannerGrad[1]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 352, W, 134);

    ctx.fillStyle = theme.bannerText;
    ctx.font = "900 54px Inter, Arial, sans-serif";
    const offerLines = wrapLines(ctx, String(pamphlet.offerBanner || "START TODAY · SPECIAL OFFER").toUpperCase(), W - 100, 2);
    if (offerLines.length === 1) {
        ctx.fillText(offerLines[0], W / 2, 438);
    } else {
        ctx.fillText(offerLines[0], W / 2, 412);
        ctx.fillText(offerLines[1], W / 2, 466);
    }

    // 4. Two-Column Services & Benefits Body
    ctx.fillStyle = theme.bodyBg;
    ctx.fillRect(0, 486, W, 378);

    const drawBulletColumn = (xStart, title, items = []) => {
        // Section Pill Header
        ctx.fillStyle = theme.pillBg;
        roundRectPath(ctx, xStart, 514, 260, 44, 12);
        ctx.fill();
        ctx.textAlign = "left";
        ctx.fillStyle = "#ffffff";
        ctx.font = "800 24px Inter, Arial, sans-serif";
        ctx.fillText(String(title || "Services").slice(0, 20), xStart + 18, 544);

        // Checklist items
        const list = (items || []).slice(0, 5);
        list.forEach((item, idx) => {
            const y = 594 + idx * 52;
            // Orange/accent checkmark circle
            ctx.fillStyle = theme.checkBg;
            ctx.beginPath();
            ctx.arc(xStart + 14, y - 8, 13, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(xStart + 8, y - 8);
            ctx.lineTo(xStart + 13, y - 3);
            ctx.lineTo(xStart + 21, y - 13);
            ctx.stroke();

            ctx.fillStyle = "#f8fafc";
            ctx.font = "700 25px Inter, Arial, sans-serif";
            const textLines = wrapLines(ctx, String(item), 430, 1);
            ctx.fillText(textLines[0] || "", xStart + 38, y);
        });
    };

    drawBulletColumn(44, pamphlet.leftTitle || "Our Services", pamphlet.leftBullets);
    drawBulletColumn(556, pamphlet.rightTitle || "Key Benefits", pamphlet.rightBullets);

    // 5. Custom AI Illustration Showcase Row
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 864, W, 290);

    if (validImgs.length >= 2) {
        const cardW = 486;
        const cardH = 250;
        validImgs.slice(0, 2).forEach((img, idx) => {
            const x = idx === 0 ? 40 : 554;
            const y = 884;
            ctx.save();
            roundRectPath(ctx, x, y, cardW, cardH, 22);
            ctx.fillStyle = "#ffffff";
            ctx.fill();
            ctx.strokeStyle = "#cbd5e1";
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.clip();
            drawCoverImage(ctx, img, x, y, cardW, cardH);
            ctx.restore();
        });
    } else if (validImgs.length === 1) {
        const img = validImgs[0];
        const cardW = 980;
        const cardH = 250;
        ctx.save();
        roundRectPath(ctx, 50, 884, cardW, cardH, 22);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.clip();
        drawCoverImage(ctx, img, 50, 884, cardW, cardH);
        ctx.restore();
    }

    drawClientBrandFooter(ctx, W, H, theme, brand, logoImg, { dark: false });

    return canvas.toDataURL("image/png");
}

/**
 * Renders a 9:16 2D Motion-Graphics Explainer Reel (720x1280 @ 30fps) with
 * synced AI voiceover + subtle background chord pad (100% browser-native Canvas + Web Audio!).
 */
export async function renderExplainerReelBlob(reel, brand = {}, themeId = "vibrant_green", onProgress = () => {}) {
    const theme = PROMPT_THEMES[themeId] || PROMPT_THEMES.vibrant_green;
    const scenes = Array.isArray(reel?.scenes) ? reel.scenes.slice(0, 5) : [];
    if (!scenes.length) throw new Error("No Reel scenes available to render.");

    const W = 720;
    const H = 1280;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    // Preload scene images & decode voiceover audio buffers
    onProgress(8);
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const decodedAudios = [];
    const loadedImages = [];

    for (let i = 0; i < scenes.length; i += 1) {
        const sc = scenes[i];
        loadedImages.push(await loadImage(sc.imageUrl || ""));
        if (sc.audioUrl) {
            try {
                const resp = await fetch(sc.audioUrl);
                const arrBuf = await resp.arrayBuffer();
                const decoded = await audioCtx.decodeAudioData(arrBuf);
                decodedAudios.push(decoded);
            } catch {
                decodedAudios.push(null);
            }
        } else {
            decodedAudios.push(null);
        }
        onProgress(10 + Math.round(((i + 1) / scenes.length) * 18));
    }

    // Build exact scene timeline synced to voiceover durations
    const timeline = [];
    let cursor = 0;
    for (let i = 0; i < scenes.length; i += 1) {
        const voDur = decodedAudios[i]?.duration || 3.8;
        const dur = Math.max(3.2, voDur + 0.55);
        timeline.push({
            scene: scenes[i],
            img: loadedImages[i],
            audio: decodedAudios[i],
            palette: theme.reelPalettes[i % theme.reelPalettes.length],
            start: cursor,
            end: cursor + dur,
            dur,
        });
        cursor += dur;
    }
    const totalDuration = cursor + 0.6;

    // Set up Web Audio destination to capture voiceover + soft uplifting pad into MediaRecorder
    const dest = audioCtx.createMediaStreamDestination();
    const masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.92;
    masterGain.connect(dest);

    const startTimeAudio = audioCtx.currentTime + 0.12;

    // Schedule each scene's voiceover cleanly at exact start offset
    timeline.forEach((slot) => {
        if (!slot.audio) return;
        const src = audioCtx.createBufferSource();
        src.buffer = slot.audio;
        const voGain = audioCtx.createGain();
        voGain.gain.value = 1.05;
        src.connect(voGain);
        voGain.connect(masterGain);
        src.start(startTimeAudio + slot.start + 0.12);
    });

    // Subtle soft ambient background pad so the Reel sounds rich & commercial
    const chordFreqs = [261.63, 329.63, 392.0];
    chordFreqs.forEach((freq) => {
        const osc = audioCtx.createOscillator();
        const padGain = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        padGain.gain.setValueAtTime(0.001, startTimeAudio);
        padGain.gain.linearRampToValueAtTime(0.025, startTimeAudio + 0.8);
        padGain.gain.setValueAtTime(0.025, startTimeAudio + Math.max(0.9, totalDuration - 1.0));
        padGain.gain.linearRampToValueAtTime(0.0001, startTimeAudio + totalDuration);
        osc.connect(padGain);
        padGain.connect(masterGain);
        osc.start(startTimeAudio);
        osc.stop(startTimeAudio + totalDuration + 0.1);
    });

    const videoStream = canvas.captureStream(30);
    const combinedStream = new MediaStream([
        ...videoStream.getVideoTracks(),
        ...dest.stream.getAudioTracks(),
    ]);

    const mimeCandidates = [
        "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
        "video/webm;codecs=vp9,opus",
        "video/webm;codecs=vp8,opus",
        "video/webm",
    ];
    const mimeType = mimeCandidates.find((m) => window.MediaRecorder?.isTypeSupported?.(m)) || "";
    const recorder = new MediaRecorder(combinedStream, mimeType ? { mimeType, videoBitsPerSecond: 3800000 } : undefined);
    const chunks = [];
    recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    const drawFrame = (elapsed) => {
        const slot = timeline.find((s) => elapsed >= s.start && elapsed < s.end) || timeline[timeline.length - 1];
        const localT = Math.max(0, elapsed - slot.start);
        const progress = Math.min(1, localT / slot.dur);
        const pal = slot.palette;
        const sc = slot.scene;

        // 1. Animated vibrant scene backdrop
        const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
        bgGrad.addColorStop(0, pal.bg[0]);
        bgGrad.addColorStop(1, pal.bg[1]);
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, W, H);

        // Floor stage band (@hyperfitness.in 2.5D stage look!)
        ctx.fillStyle = pal.floor;
        ctx.fillRect(0, H - 255, W, 255);

        // Soft glowing sunburst circle
        const sunGrad = ctx.createRadialGradient(W / 2, H * 0.44, 30, W / 2, H * 0.44, 380);
        sunGrad.addColorStop(0, "rgba(255,255,255,0.30)");
        sunGrad.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = sunGrad;
        ctx.fillRect(0, 0, W, H);

        // 2. Giant drifting outlined watermark word behind scene
        if (sc.watermark) {
            ctx.save();
            ctx.textAlign = "center";
            ctx.font = "900 165px Inter, Arial, sans-serif";
            ctx.fillStyle = pal.watermark;
            const driftX = (progress - 0.5) * 34;
            ctx.fillText(String(sc.watermark).toUpperCase().slice(0, 8), W / 2 + driftX, 340);
            ctx.restore();
        }

        // 3. Top Kinetic Headline with Accent-Colored Keyword
        const enterEase = Math.min(1, localT / 0.45);
        const slideY = (1 - Math.pow(1 - enterEase, 3)) * 0 + (1 - enterEase) * 26;
        ctx.save();
        ctx.globalAlpha = enterEase;
        ctx.textAlign = "center";
        ctx.font = "900 50px Inter, Arial, sans-serif";
        ctx.fillStyle = pal.ink;
        ctx.fillText(String(sc.headlinePrefix || "").trim(), W / 2, 138 + slideY);

        ctx.font = "900 62px Inter, Arial, sans-serif";
        ctx.fillStyle = pal.accent;
        ctx.fillText(String(sc.headlineAccent || "").trim().toUpperCase(), W / 2, 208 + slideY);
        ctx.restore();

        // 4. Center Animated Content (Vector Illustration OR Animated 3-Step Checklist!)
        if (sc.role === "steps" && Array.isArray(sc.checklist) && sc.checklist.length) {
            const stepsList = sc.checklist.slice(0, 3);
            stepsList.forEach((stepText, idx) => {
                const stepReveal = Math.min(1, Math.max(0, (localT - idx * 0.65) / 0.42));
                if (stepReveal <= 0) return;
                const y = 340 + idx * 172;
                const offsetX = (1 - Math.pow(1 - stepReveal, 3)) * 90;
                ctx.save();
                ctx.globalAlpha = stepReveal;
                roundRectPath(ctx, 56 + offsetX, y, W - 112, 136, 26);
                ctx.fillStyle = "#ffffff";
                ctx.shadowColor = "rgba(0,0,0,0.22)";
                ctx.shadowBlur = 24;
                ctx.shadowOffsetY = 10;
                ctx.fill();
                ctx.shadowBlur = 0;

                // Number pill
                ctx.fillStyle = idx === 0 ? "#2563eb" : idx === 1 ? "#16a34a" : "#ea580c";
                roundRectPath(ctx, 82 + offsetX, y + 34, 68, 68, 20);
                ctx.fill();
                ctx.textAlign = "center";
                ctx.fillStyle = "#ffffff";
                ctx.font = "900 34px Inter, Arial, sans-serif";
                ctx.fillText(String(idx + 1), 116 + offsetX, y + 80);

                // Step label
                ctx.textAlign = "left";
                ctx.fillStyle = "#0f172a";
                ctx.font = "800 28px Inter, Arial, sans-serif";
                const sLines = wrapLines(ctx, String(stepText).toUpperCase(), W - 265, 2);
                if (sLines.length === 1) {
                    ctx.fillText(sLines[0], 174 + offsetX, y + 78);
                } else {
                    ctx.fillText(sLines[0], 174 + offsetX, y + 62);
                    ctx.fillText(sLines[1], 174 + offsetX, y + 98);
                }
                ctx.restore();
            });
        } else if (slot.img) {
            const bobY = Math.sin(localT * 2.2) * 7;
            const zoom = 0.98 + 0.06 * progress;
            const cardW = 540;
            const cardH = 540;
            const cx = W / 2;
            const cy = 578 + bobY;

            ctx.save();
            ctx.translate(cx, cy);
            ctx.scale(zoom, zoom);
            roundRectPath(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 42);
            ctx.fillStyle = "#ffffff";
            ctx.shadowColor = "rgba(0,0,0,0.28)";
            ctx.shadowBlur = 34;
            ctx.shadowOffsetY = 16;
            ctx.fill();
            ctx.shadowBlur = 0;
            ctx.clip();

            // Fill smoothly for rich Pixar-3D AI Avatar frames while keeping clean framing
            const scImg = Math.max(cardW / slot.img.width, cardH / slot.img.height);
            const dw = slot.img.width * scImg;
            const dh = slot.img.height * scImg;
            ctx.drawImage(slot.img, -dw / 2, -dh / 2, dw, dh);
            ctx.restore();

            // Subtle animated live-presenter voice waveform pill at bottom of Avatar card
            if (slot.audio) {
                ctx.save();
                const waveW = 112;
                const waveH = 28;
                const wx = W / 2 - waveW / 2;
                const wy = cy + cardH / 2 - 44;
                roundRectPath(ctx, wx, wy, waveW, waveH, 14);
                ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
                ctx.fill();
                for (let b = 0; b < 7; b += 1) {
                    const barH = 6 + Math.abs(Math.sin(localT * 9 + b * 1.1)) * 12;
                    ctx.fillStyle = "#38bdf8";
                    roundRectPath(ctx, wx + 18 + b * 12, wy + (waveH - barH) / 2, 5, barH, 3);
                    ctx.fill();
                }
                ctx.restore();
            }
        }

        // Extra CTA Contact Card on Final Scene — Always highlights the CLIENT's business, never ORVA!
        const clientName = String(brand.shopName || "").trim();
        const clientPhone = String(brand.whatsapp || brand.phone || "").trim();
        const clientWebsite = String(brand.website || "").trim().replace(/^https?:\/\//i, "");

        if (sc.role === "cta") {
            const ctaY = 852;
            const hasSubLine = Boolean((clientName && clientPhone) || clientWebsite);
            const ctaH = hasSubLine ? 150 : 126;
            ctx.save();
            roundRectPath(ctx, 56, ctaY, W - 112, ctaH, 28);
            ctx.fillStyle = "rgba(15,23,42,0.90)";
            ctx.strokeStyle = "rgba(125,211,252,0.58)";
            ctx.lineWidth = 2.5;
            ctx.fill();
            ctx.stroke();

            ctx.textAlign = "center";
            ctx.fillStyle = "#38bdf8";
            ctx.font = "800 20px Inter, Arial, sans-serif";
            ctx.fillText(String(sc.ctaBadge || "DM / WHATSAPP TODAY").toUpperCase(), W / 2, ctaY + 38);

            // Primary highlight: Client Business Name (or phone if no business name)
            ctx.fillStyle = "#ffffff";
            ctx.font = "900 32px Inter, Arial, sans-serif";
            const primaryLine = clientName || clientPhone || "DM Us to Get Started";
            ctx.fillText(String(primaryLine).slice(0, 28), W / 2, ctaY + 84);

            // Secondary contact line: Client Phone/Handle &/or Website
            if (hasSubLine) {
                const isReelPhone = /\d{6,}/.test(clientPhone);
                const subContact = [
                    clientName && clientPhone ? `${isReelPhone ? "📞" : "✦"} ${clientPhone}` : "",
                    clientWebsite ? `🌐 ${clientWebsite}` : "",
                ].filter(Boolean).join("  ·  ");
                ctx.fillStyle = "#e2e8f0";
                ctx.font = "700 22px Inter, Arial, sans-serif";
                ctx.fillText(subContact.slice(0, 42), W / 2, ctaY + 124);
            }
            ctx.restore();
        }

        // 5. Dynamic Lower-Third Subtitle Pill (Synced to Narration!)
        if (sc.subtitle) {
            ctx.save();
            ctx.font = "800 26px Inter, Arial, sans-serif";
            const subLines = wrapLines(ctx, sc.subtitle, W - 116, 2);
            const pillH = subLines.length === 1 ? 66 : 102;
            const pillY = H - 210;
            roundRectPath(ctx, 44, pillY, W - 88, pillH, 22);
            ctx.fillStyle = "rgba(10,16,30,0.88)";
            ctx.fill();

            ctx.textAlign = "center";
            ctx.fillStyle = "#ffffff";
            subLines.forEach((line, idx) => {
                ctx.fillText(line, W / 2, pillY + 42 + idx * 34);
            });
            ctx.restore();
        }

        // Client Business Highlight at Bottom Center
        if (clientName || clientPhone) {
            ctx.save();
            ctx.textAlign = "center";
            ctx.fillStyle = "rgba(255,255,255,0.95)";
            ctx.font = "800 22px Inter, Arial, sans-serif";
            const bottomBrand = clientName
                ? `${clientName}${clientPhone ? ` · ${clientPhone}` : ""}`
                : clientPhone;
            ctx.fillText(bottomBrand.slice(0, 40), W / 2, H - 56);
            ctx.restore();
        }

        // Small subtle corner watermark: @OrvaSoftware (top-right corner, never confuses CTA!)
        ctx.save();
        roundRectPath(ctx, W - 178, 28, 152, 32, 16);
        ctx.fillStyle = "rgba(15, 23, 42, 0.42)";
        ctx.fill();
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
        ctx.font = "700 15px Inter, Arial, sans-serif";
        ctx.fillText("@OrvaSoftware", W - 102, 49);
        ctx.restore();
    };

    const donePromise = new Promise((resolve) => {
        recorder.onstop = () => {
            const finalMime = recorder.mimeType || mimeType || "video/webm";
            const blob = new Blob(chunks, { type: finalMime });
            audioCtx.close().catch(() => {});
            resolve({ blob, durationSec: totalDuration, mimeType: finalMime });
        };
    });

    recorder.start(250);
    const startWall = performance.now();

    await new Promise((resolve) => {
        function loop() {
            const elapsed = (performance.now() - startWall) / 1000;
            drawFrame(Math.min(elapsed, totalDuration));
            onProgress(28 + Math.min(70, Math.round((elapsed / totalDuration) * 70)));
            if (elapsed >= totalDuration) {
                resolve();
                return;
            }
            window.requestAnimationFrame(loop);
        }
        window.requestAnimationFrame(loop);
    });

    recorder.stop();
    const output = await donePromise;
    onProgress(100);
    return output;
}
