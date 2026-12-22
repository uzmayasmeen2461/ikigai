export const ORVA_PAID_PLANS = {
    "initial-setup": {
        slug: "initial-setup",
        name: "One-Time Setup",
        amountInr: 1999,
        periodLabel: "one-time",
        durationDays: 30,
        unlocksBusinessPro: false,
        description:
            "Complete workspace onboarding, Excel/CSV/Tally or photo catalog setup, Instagram & Facebook connection, and first campaign ready to publish.",
    },
    "orva-growth": {
        slug: "orva-growth",
        name: "ORVA Growth",
        amountInr: 2500,
        periodLabel: "/month",
        durationDays: 30,
        unlocksBusinessPro: false,
        description:
            "All-in-one AI social marketing — AI Inventory, Reel/Carousel/Story Studios, 24/7 IG & FB Auto-Posting, AI Teammates Hub & mobile app access.",
    },
    "business-pro": {
        slug: "business-pro",
        name: "ORVA Business Pro",
        amountInr: 4000,
        periodLabel: "/month",
        durationDays: 30,
        unlocksBusinessPro: true,
        description:
            "Complete showroom & service OS — Per-item Margin + GST Billing, Tally/Excel AI Photo Auto-Map, WhatsApp CRM alerts & full ORVA Growth included.",
    },
    "managed-ads": {
        slug: "managed-ads",
        name: "Managed Ads Add-On",
        amountInr: 4999,
        periodLabel: "/month (+ ad budget)",
        durationDays: 30,
        unlocksBusinessPro: false,
        description:
            "Done-for-you Instagram, Facebook, Click-to-WhatsApp & Google Ads management at a fraction of agency cost. Client pays ad budget directly to Meta/Google.",
    },
};

export function getOrvaPaidPlan(slug = "") {
    const key = String(slug || "").trim().toLowerCase();
    if (ORVA_PAID_PLANS[key]) return ORVA_PAID_PLANS[key];
    // Backward-compatible aliases
    if (key === "advanced-automation" || key === "catalog-management") {
        return ORVA_PAID_PLANS["orva-growth"];
    }
    return null;
}

export const ORVA_ADMIN_WHATSAPP = "919281307982";
