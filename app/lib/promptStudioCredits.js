import { createSupabaseServiceRole, hasSupabaseServiceRoleKey } from "./supabaseServer";
import { evaluateClientAccess, getUserRole } from "./onboarding";
import { istTodayISO, toISTISOString } from "./istDate";

export const PROMPT_CREDIT_COSTS = {
    pamphlet: 1,
    reel: 3,
    both: 4,
};

export function creditCostForOutput(outputType = "both") {
    const key = String(outputType || "both").toLowerCase();
    return PROMPT_CREDIT_COSTS[key] || PROMPT_CREDIT_COSTS.both;
}

function currentMonthKey() {
    return istTodayISO().slice(0, 7); // YYYY-MM in IST
}

function baseAllowanceForAccess(access = {}, appMeta = {}) {
    if (!access?.accessGranted) return 0;
    if (access.isTrial && !access.isPaid) {
        // Strict 7-day free trial limit: 4 credits total (= max 1 Flyer + 1 Animated Video)
        return 4;
    }
    const slug = String(access.subscription?.packages?.slug || "").toLowerCase();
    const name = String(access.subscription?.packages?.name || access.planName || "").toLowerCase();
    if (appMeta?.business_pro_enabled || slug.includes("business-pro") || slug.includes("advanced") || name.includes("pro") || name.includes("managed")) {
        return 50;
    }
    if (slug.includes("growth") || slug.includes("catalog") || name.includes("growth")) {
        return 25;
    }
    return 10;
}

export async function getPromptStudioUsage(userId, fallbackUser = null) {
    if (!hasSupabaseServiceRoleKey()) {
        return {
            ok: true,
            unlimited: false,
            isTrial: true,
            trialExpired: false,
            accessGranted: true,
            planLabel: "7-Day Free Trial",
            baseCredits: 4,
            bonusCredits: 0,
            usedCredits: 0,
            remainingCredits: 4,
            costs: PROMPT_CREDIT_COSTS,
        };
    }

    const supabase = createSupabaseServiceRole();
    const role = await getUserRole(supabase, userId);

    if (role === "admin" || role === "partner") {
        return {
            ok: true,
            unlimited: true,
            isTrial: false,
            trialExpired: false,
            accessGranted: true,
            planLabel: role === "admin" ? "ORVA Admin (Unlimited)" : "ORVA Specialist",
            baseCredits: 9999,
            bonusCredits: 0,
            usedCredits: 0,
            remainingCredits: 9999,
            costs: PROMPT_CREDIT_COSTS,
        };
    }

    const [access, authLookup] = await Promise.all([
        evaluateClientAccess(supabase, userId, {
            email: fallbackUser?.email || null,
            userCreatedAt: fallbackUser?.created_at || null,
            createIfMissing: true,
        }),
        supabase.auth.admin.getUserById(userId).catch(() => ({ data: { user: null } })),
    ]);

    const authUser = authLookup?.data?.user || fallbackUser || {};
    const appMeta = authUser?.app_metadata || {};
    const stored = appMeta.prompt_studio_usage || {};

    const monthKey = currentMonthKey();
    const isTrial = Boolean(access.isTrial && !access.isPaid);
    const baseCredits = baseAllowanceForAccess(access, appMeta);
    const bonusCredits = Math.max(0, Number(stored.bonus_credits || 0));

    // Trial quota is lifetime for the 7-day trial; paid quota resets each month
    const usedCredits = isTrial
        ? Math.max(0, Number(stored.trial_used || 0))
        : stored.month === monthKey
            ? Math.max(0, Number(stored.month_used || 0))
            : 0;

    const totalAvailable = baseCredits + bonusCredits;
    const remainingCredits = access.accessGranted ? Math.max(0, totalAvailable - usedCredits) : 0;

    return {
        ok: access.accessGranted,
        unlimited: false,
        isTrial,
        trialExpired: Boolean(access.trialExpired),
        accessGranted: Boolean(access.accessGranted),
        planLabel: isTrial ? "7-Day Free Trial (1 Flyer + 1 Video)" : (access.planName || "ORVA Active Plan"),
        baseCredits,
        bonusCredits,
        usedCredits,
        totalCredits: totalAvailable,
        remainingCredits,
        monthKey,
        costs: PROMPT_CREDIT_COSTS,
        rawMeta: appMeta,
    };
}

export async function deductPromptStudioCredits(userId, cost, fallbackUser = null) {
    const usage = await getPromptStudioUsage(userId, fallbackUser);
    if (!usage.accessGranted) {
        return {
            ok: false,
            status: 402,
            error: "Your 7-day ORVA free trial has ended. Please contact ORVA Admin to activate your plan.",
            usage,
        };
    }

    if (usage.unlimited) {
        return { ok: true, usage };
    }

    if (usage.remainingCredits < cost) {
        const msg = usage.isTrial
            ? `Your 7-day trial includes 4 AI Credits (1 Flyer + 1 Animated Video). You have ${usage.remainingCredits} credit(s) left, and this needs ${cost}. Upgrade your plan to unlock monthly AI Flyers & Reels!`
            : `Not enough AI Studio credits (${usage.remainingCredits} left, needs ${cost}). Contact ORVA Admin to add a 30-credit top-up pack (₹499).`;
        return { ok: false, status: 402, error: msg, usage };
    }

    if (!hasSupabaseServiceRoleKey()) {
        return { ok: true, usage };
    }

    const supabase = createSupabaseServiceRole();
    const existingMeta = usage.rawMeta || {};
    const prev = existingMeta.prompt_studio_usage || {};
    const monthKey = usage.monthKey || currentMonthKey();

    let nextTrialUsed = Math.max(0, Number(prev.trial_used || 0));
    let nextMonthUsed = prev.month === monthKey ? Math.max(0, Number(prev.month_used || 0)) : 0;
    let nextBonus = Math.max(0, Number(prev.bonus_credits || 0));

    if (usage.isTrial) {
        const baseRemaining = Math.max(0, usage.baseCredits - nextTrialUsed);
        if (cost <= baseRemaining) {
            nextTrialUsed += cost;
        } else {
            const overflow = cost - baseRemaining;
            nextTrialUsed += baseRemaining;
            nextBonus = Math.max(0, nextBonus - overflow);
        }
    } else {
        const baseRemaining = Math.max(0, usage.baseCredits - nextMonthUsed);
        if (cost <= baseRemaining) {
            nextMonthUsed += cost;
        } else {
            const overflow = cost - baseRemaining;
            nextMonthUsed += baseRemaining;
            nextBonus = Math.max(0, nextBonus - overflow);
        }
    }

    const updatedUsageObj = {
        ...prev,
        month: monthKey,
        trial_used: nextTrialUsed,
        month_used: nextMonthUsed,
        bonus_credits: nextBonus,
        last_used_at: toISTISOString(new Date()),
    };

    await supabase.auth.admin.updateUserById(userId, {
        app_metadata: {
            ...existingMeta,
            prompt_studio_usage: updatedUsageObj,
        },
    });

    const refreshed = await getPromptStudioUsage(userId, fallbackUser);
    return { ok: true, usage: refreshed };
}
