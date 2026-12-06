import { createSupabaseServiceRole, hasSupabaseServiceRoleKey } from "./supabaseServer";
import { istTodayISO, toISTISOString } from "./istDate";

export const FREE_TRIAL_DAYS = 3;
const FREE_TRIAL_MS = FREE_TRIAL_DAYS * 24 * 60 * 60 * 1000;

export const packageSeeds = [
    {
        name: "ORVA Free Trial",
        slug: "free-trial",
        price_amount: 0,
        billing_cycle: "one_time",
        description: "3 days of full ORVA access to test product uploads, AI inventory, and social publishing.",
        features: [
            "3-day free trial",
            "Mobile photo upload + AI inventory",
            "Reel, Carousel & Story Studios",
            "Preview Studio",
            "Contact admin after 3 days to activate",
        ],
    },
    {
        name: "ORVA Initial Setup",
        slug: "initial-setup",
        price_amount: 2000,
        billing_cycle: "one_time",
        description: "For businesses starting their first ORVA catalog and product workspace.",
        features: [
            "Initial ORVA setup",
            "Inventory list or photo + price onboarding",
            "AI image-to-product matching",
            "Product list creation",
            "Store and social preview setup",
            "Basic caption generation",
        ],
    },
    {
        name: "ORVA Catalog Management",
        slug: "catalog-management",
        price_amount: 7000,
        billing_cycle: "monthly",
        description: "For businesses that want WhatsApp catalog management and manual social channel work.",
        features: [
            "WhatsApp catalog management",
            "Manual Instagram and Facebook update support",
            "Catalog cleanup",
            "Product updates",
            "Digital setup specialist support",
        ],
    },
    {
        name: "ORVA Advanced Automation",
        slug: "advanced-automation",
        price_amount: 15000,
        billing_cycle: "monthly",
        description: "For businesses that want automated messaging, advanced campaigns, and growth features.",
        features: [
            "Advanced automation features",
            "Automated campaign scheduling",
            "Automated messaging support where available",
            "Priority publishing support",
            "Growth recommendations",
        ],
    },
];

export const onboardingStatusLabels = {
    draft: "Draft",
    submitted: "Submitted",
    approved: "Approved",
    activated: "Activated",
    rejected: "Rejected",
};

export function defaultPackages() {
    return packageSeeds.map((item, index) => ({
        id: item.slug,
        is_active: true,
        created_at: new Date(2026, 0, index + 1).toISOString(),
        ...item,
    }));
}

export function amountLabel(amount = 0) {
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0,
    }).format(Number(amount || 0));
}

export async function getUserRole(supabase, userId) {
    const { data } = await supabase.from("users").select("role").eq("id", userId).maybeSingle();
    const role = String(data?.role || "client").toLowerCase();
    if (role === "admin") return "admin";
    if (role === "partner" || role === "worker") return "partner";
    return "client";
}

export async function fetchPackages(supabase) {
    const { data, error } = await supabase
        .from("packages")
        .select("*")
        .eq("is_active", true)
        .order("price_amount", { ascending: true });

    if (error || !data?.length) return defaultPackages();
    return data;
}

export async function findPackageByFlow(supabase, selectedFlow) {
    const slug = "initial-setup";
    const packages = await fetchPackages(supabase);
    return packages.find((item) => item.slug === slug) || null;
}

export async function getTrialPackage(supabase) {
    const packages = await fetchPackages(supabase);
    return packages.find((item) => item.slug === "free-trial") || null;
}

function isTrialSubscriptionRow(sub = {}) {
    const slug = String(sub?.packages?.slug || "").toLowerCase();
    const name = String(sub?.packages?.name || "").toLowerCase();
    if (slug === "free-trial" || name.includes("free trial")) return true;
    if (!sub?.package_id && Number(sub?.packages?.price_amount || 0) === 0 && sub?.end_date) return true;
    return false;
}

function endOfIstDayMs(dateStr) {
    if (!dateStr) return null;
    const parsed = new Date(`${String(dateStr).slice(0, 10)}T23:59:59+05:30`);
    return Number.isFinite(parsed.getTime()) ? parsed.getTime() : null;
}

function daysBetweenDateStrings(startStr, endStr) {
    if (!startStr || !endStr) return 0;
    const a = new Date(`${String(startStr).slice(0, 10)}T00:00:00Z`).getTime();
    const b = new Date(`${String(endStr).slice(0, 10)}T00:00:00Z`).getTime();
    if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
    return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

function remainingBreakdown(endsAtMs) {
    const remainingMs = Math.max(0, endsAtMs - Date.now());
    const totalHours = Math.ceil(remainingMs / (60 * 60 * 1000));
    const daysRemaining = Math.floor(remainingMs / (24 * 60 * 60 * 1000));
    const hoursRemaining = Math.max(0, Math.ceil((remainingMs - daysRemaining * 24 * 60 * 60 * 1000) / (60 * 60 * 1000)));
    return { remainingMs, totalHours, daysRemaining, hoursRemaining };
}

export async function getClientSubscription(supabase, clientId) {
    const access = await evaluateClientAccess(supabase, clientId, { createIfMissing: false });
    return access.accessGranted ? access.subscription : null;
}

export async function evaluateClientAccess(
    supabase,
    clientId,
    { email = null, phone = null, userCreatedAt = null, createIfMissing = true } = {}
) {
    const today = istTodayISO();
    const { data: rows } = await supabase
        .from("subscriptions")
        .select("*, packages(name, slug, price_amount, billing_cycle)")
        .eq("client_id", clientId)
        .order("created_at", { ascending: false })
        .limit(10);

    const subscriptions = rows || [];

    // 1. Check for an active paid / admin-activated subscription first.
    const activePaid = subscriptions.find((sub) => {
        if (sub.status !== "active") return false;
        if (isTrialSubscriptionRow(sub)) return false;
        if (sub.end_date && String(sub.end_date).slice(0, 10) < today) return false;
        return true;
    });

    if (activePaid) {
        return {
            accessGranted: true,
            isPaid: true,
            isTrial: false,
            trialExpired: false,
            daysRemaining: activePaid.end_date ? Math.max(0, daysBetweenDateStrings(today, activePaid.end_date)) : null,
            hoursRemaining: null,
            trialEndsAt: activePaid.end_date || null,
            planName: activePaid.packages?.name || "ORVA Active Plan",
            subscription: activePaid,
        };
    }

    // 2. Check existing free-trial subscription (never auto-renew an expired trial).
    const existingTrial = subscriptions.find((sub) => isTrialSubscriptionRow(sub));
    if (existingTrial) {
        if (existingTrial.status !== "active") {
            return {
                accessGranted: false,
                isPaid: false,
                isTrial: true,
                trialExpired: true,
                daysRemaining: 0,
                hoursRemaining: 0,
                trialEndsAt: existingTrial.end_date || existingTrial.created_at,
                planName: existingTrial.packages?.name || "ORVA 3-Day Free Trial",
                subscription: existingTrial,
            };
        }

        const spanDays = daysBetweenDateStrings(existingTrial.start_date, existingTrial.end_date);
        const createdMs = new Date(existingTrial.created_at || Date.now()).getTime();
        const endDayMs = endOfIstDayMs(existingTrial.end_date);
        // If an admin extended the trial beyond the standard 3-day span, honor end_date;
        // otherwise use exact 72 hours from creation (or end_date if shorter).
        let trialEndsAtMs = createdMs + FREE_TRIAL_MS;
        if (endDayMs && spanDays > FREE_TRIAL_DAYS) {
            trialEndsAtMs = endDayMs;
        } else if (endDayMs && endDayMs < trialEndsAtMs) {
            trialEndsAtMs = endDayMs;
        }

        if (Date.now() >= trialEndsAtMs) {
            await supabase
                .from("subscriptions")
                .update({ status: "expired" })
                .eq("id", existingTrial.id)
                .catch(() => null);

            return {
                accessGranted: false,
                isPaid: false,
                isTrial: true,
                trialExpired: true,
                daysRemaining: 0,
                hoursRemaining: 0,
                trialEndsAt: new Date(trialEndsAtMs).toISOString(),
                planName: existingTrial.packages?.name || "ORVA 3-Day Free Trial",
                subscription: { ...existingTrial, status: "expired" },
            };
        }

        const { daysRemaining, hoursRemaining } = remainingBreakdown(trialEndsAtMs);
        return {
            accessGranted: true,
            isPaid: false,
            isTrial: true,
            trialExpired: false,
            daysRemaining,
            hoursRemaining,
            trialEndsAt: new Date(trialEndsAtMs).toISOString(),
            planName: existingTrial.packages?.name || "ORVA 3-Day Free Trial",
            subscription: existingTrial,
        };
    }

    // 3. If they had an expired/cancelled paid plan and no trial, block access.
    if (subscriptions.length > 0) {
        return {
            accessGranted: false,
            isPaid: false,
            isTrial: false,
            trialExpired: true,
            daysRemaining: 0,
            hoursRemaining: 0,
            trialEndsAt: subscriptions[0].end_date || null,
            planName: subscriptions[0].packages?.name || "ORVA Subscription",
            subscription: subscriptions[0],
        };
    }

    // 4. First-time business owner joiner: provision a one-time 3-day free trial.
    let anchorDate = userCreatedAt ? new Date(userCreatedAt) : null;
    if (!anchorDate || !Number.isFinite(anchorDate.getTime())) {
        const authUser = await supabase.auth.admin?.getUserById(clientId).catch(() => null);
        const createdAt = authUser?.data?.user?.created_at;
        anchorDate = createdAt ? new Date(createdAt) : new Date();
    }
    if (!Number.isFinite(anchorDate.getTime())) {
        anchorDate = new Date();
    }

    const trialEndsAtMs = anchorDate.getTime() + FREE_TRIAL_MS;
    const alreadyExpired = Date.now() >= trialEndsAtMs;

    if (!createIfMissing) {
        const { daysRemaining, hoursRemaining } = remainingBreakdown(trialEndsAtMs);
        return {
            accessGranted: !alreadyExpired,
            isPaid: false,
            isTrial: true,
            trialExpired: alreadyExpired,
            daysRemaining,
            hoursRemaining,
            trialEndsAt: new Date(trialEndsAtMs).toISOString(),
            planName: "ORVA 3-Day Free Trial",
            subscription: null,
        };
    }

    const trialPackage = await getTrialPackage(supabase);
    const startDate = toISTISOString(anchorDate).slice(0, 10);
    const endDate = toISTISOString(new Date(trialEndsAtMs)).slice(0, 10);

    const subscriptionValues = {
        client_id: clientId,
        package_id: trialPackage?.id && trialPackage.id !== "free-trial" ? trialPackage.id : null,
        application_id: null,
        status: alreadyExpired ? "expired" : "active",
        start_date: startDate,
        end_date: endDate,
        activated_email: email || null,
        activated_phone: phone || null,
    };

    let { data, error } = await supabase
        .from("subscriptions")
        .insert(subscriptionValues)
        .select("*, packages(name, slug, price_amount, billing_cycle)")
        .single();

    if (error && /activated_(email|phone)|schema cache|column/i.test(error.message || "")) {
        const { activated_email, activated_phone, ...fallbackValues } = subscriptionValues;
        const fallback = await supabase
            .from("subscriptions")
            .insert(fallbackValues)
            .select("*, packages(name, slug, price_amount, billing_cycle)")
            .single();
        data = fallback.data;
        error = fallback.error;
    }

    const { daysRemaining, hoursRemaining } = remainingBreakdown(trialEndsAtMs);
    return {
        accessGranted: !alreadyExpired,
        isPaid: false,
        isTrial: true,
        trialExpired: alreadyExpired,
        daysRemaining: alreadyExpired ? 0 : daysRemaining,
        hoursRemaining: alreadyExpired ? 0 : hoursRemaining,
        trialEndsAt: new Date(trialEndsAtMs).toISOString(),
        planName: data?.packages?.name || "ORVA 3-Day Free Trial",
        subscription: data || null,
    };
}

export async function ensureTrialSubscription(supabase, clientId, values = {}) {
    const access = await evaluateClientAccess(supabase, clientId, values);
    return access.accessGranted ? access.subscription : null;
}

export async function getLatestClientApplication(supabase, clientId) {
    const { data } = await supabase
        .from("client_applications")
        .select("*, packages(name, slug, price_amount, billing_cycle, features)")
        .eq("client_id", clientId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

    return data || null;
}

export async function requireActiveSubscription(userId) {
    if (!hasSupabaseServiceRoleKey()) {
        return { ok: false, error: "ORVA account activation requires SUPABASE_SERVICE_ROLE_KEY on the server." };
    }

    const supabase = createSupabaseServiceRole();
    const role = await getUserRole(supabase, userId);
    if (role === "admin" || role === "partner") {
        return { ok: true, subscription: { status: "active", packages: { slug: "managed", name: "ORVA Staff" } } };
    }

    const access = await evaluateClientAccess(supabase, userId);
    if (!access.accessGranted) {
        return {
            ok: false,
            status: 402,
            trialExpired: access.trialExpired,
            error: "Your 3-day ORVA free trial has ended. Please contact the ORVA Admin to complete payment and activate your account.",
        };
    }

    return { ok: true, subscription: access.subscription, access };
}
