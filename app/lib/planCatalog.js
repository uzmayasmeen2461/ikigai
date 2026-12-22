export const ORVA_PAID_PLANS = {
    "initial-setup": {
        slug: "initial-setup",
        name: "Initial Setup",
        amountInr: 2000,
        periodLabel: "one-time",
        durationDays: 30,
        unlocksBusinessPro: false,
        description: "ORVA workspace setup, inventory cleanup & first digital catalog workspace.",
    },
    "catalog-management": {
        slug: "catalog-management",
        name: "Catalog Management",
        amountInr: 7000,
        periodLabel: "/3 months",
        durationDays: 90,
        unlocksBusinessPro: false,
        description: "3 months of ORVA access + human-assisted WhatsApp & social catalog updates.",
    },
    "advanced-automation": {
        slug: "advanced-automation",
        name: "Advanced Automation",
        amountInr: 15000,
        periodLabel: "/3 months",
        durationDays: 90,
        unlocksBusinessPro: false,
        description: "3 months of 24/7 IG & FB auto-posting, Marketing Content campaigns & AI Teammates.",
    },
    "business-pro": {
        slug: "business-pro",
        name: "ORVA Business Pro",
        amountInr: 30000,
        periodLabel: "all-in-one (1 year)",
        durationDays: 365,
        unlocksBusinessPro: true,
        description: "Complete showroom & service OS — GST billing, Tally/Excel sync, WhatsApp CRM & full ORVA AI marketing.",
    },
};

export function getOrvaPaidPlan(slug = "") {
    const key = String(slug || "").trim().toLowerCase();
    return ORVA_PAID_PLANS[key] || null;
}

export const ORVA_ADMIN_WHATSAPP = "919281307982";
