export const ORVA_PAID_PLANS = {
    "initial-setup": {
        slug: "initial-setup",
        name: "One-Time Registration & Setup",
        amountInr: 1999,
        periodLabel: "one-time",
        durationDays: 30,
        unlocksBusinessPro: false,
        description:
            "Complete workspace onboarding, Excel/CSV/Tally or photo catalog setup, Instagram & Facebook connection, and first week of posts ready.",
    },
    "orva-growth": {
        slug: "orva-growth",
        name: "ORVA Growth",
        amountInr: 3999,
        periodLabel: "/3 months",
        durationDays: 90,
        unlocksBusinessPro: false,
        description:
            "3 months of AI social marketing — AI Inventory, Reel/Carousel/Story Studios, 24/7 IG & FB Auto-Posting, AI Teammates Hub & mobile app.",
    },
    "business-pro": {
        slug: "business-pro",
        name: "ORVA Business Pro",
        amountInr: 5999,
        periodLabel: "/3 months",
        durationDays: 90,
        unlocksBusinessPro: true,
        description:
            "3 months of the complete showroom & service OS — GST + Margin Billing, Estimates/Quotes/Invoices, Tally/Excel AI Photo Auto-Map, WhatsApp CRM & full ORVA Growth.",
    },
    "managed-ads": {
        slug: "managed-ads",
        name: "Managed Ads Add-On",
        amountInr: 4999,
        periodLabel: "/month (+ client ad budget)",
        durationDays: 30,
        unlocksBusinessPro: false,
        description:
            "Done-for-you Instagram, Facebook, Click-to-WhatsApp & Google Ads management at a fraction of agency cost. Client pays ad budget directly to Meta/Google.",
    },
    "human-assisted": {
        slug: "human-assisted",
        name: "Human-Assisted Managed Plan",
        amountInr: 14999,
        periodLabel: "/3 months (+₹2,000 with ORVA Growth)",
        durationDays: 90,
        unlocksBusinessPro: false,
        description:
            "A dedicated ORVA specialist handles your catalog uploads, photo editing, Reels/posts, publishing & customer updates for 3 months. Add full ORVA Growth suite for just +₹2,000.",
    },
};

export function getOrvaPaidPlan(slug = "") {
    const key = String(slug || "").trim().toLowerCase();
    if (ORVA_PAID_PLANS[key]) return ORVA_PAID_PLANS[key];
    if (key === "advanced-automation" || key === "catalog-management") {
        return ORVA_PAID_PLANS["orva-growth"];
    }
    return null;
}

export const ORVA_ADMIN_WHATSAPP = "919281307982";

export function buildAdminWhatsAppPurchaseUrl(planName, priceLabel) {
    const text = `Hi ORVA Admin, I would like to purchase the ${planName} (${priceLabel}) plan. Please share payment details to activate my ORVA account.`;
    return `https://wa.me/${ORVA_ADMIN_WHATSAPP}?text=${encodeURIComponent(text)}`;
}
