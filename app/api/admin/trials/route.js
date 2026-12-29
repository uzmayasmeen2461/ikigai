import { NextResponse } from "next/server";
import { evaluateClientAccess, fetchPackages, getUserRole } from "../../../lib/onboarding";
import { istTodayISO, toISTISOString } from "../../../lib/istDate";
import { createSupabaseServiceRole, getAuthenticatedUser, hasSupabaseServiceRoleKey } from "../../../lib/supabaseServer";

async function requireAdmin(request) {
    const { user, error } = await getAuthenticatedUser(request);
    if (error || !user) return { ok: false, status: 401, error: error || "Not authenticated." };
    if (!hasSupabaseServiceRoleKey()) {
        return { ok: false, status: 503, error: "SUPABASE_SERVICE_ROLE_KEY is required for admin trial controls." };
    }
    const supabase = createSupabaseServiceRole();
    const role = await getUserRole(supabase, user.id);
    if (role !== "admin") return { ok: false, status: 403, error: "Admin access required." };
    return { ok: true, user, supabase };
}

export async function GET(request) {
    try {
        const auth = await requireAdmin(request);
        if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

        const { supabase } = auth;
        const { data: users, error } = await supabase
            .from("users")
            .select("id, name, role, created_at")
            .order("created_at", { ascending: false });

        if (error) {
            return NextResponse.json({ error: error.message || "Could not load business owners." }, { status: 500 });
        }

        const clients = (users || []).filter((u) => {
            const r = String(u.role || "client").toLowerCase();
            return r !== "admin" && r !== "worker" && r !== "partner";
        });

        const authUsersResult = await supabase.auth.admin.listUsers({ perPage: 500 }).catch(() => ({ data: { users: [] } }));
        const authMap = new Map((authUsersResult?.data?.users || []).map((u) => [u.id, u]));

        const items = await Promise.all(
            clients.map(async (client) => {
                const authUser = authMap.get(client.id);
                let access;
                try {
                    access = await evaluateClientAccess(supabase, client.id, {
                        email: authUser?.email || null,
                        userCreatedAt: authUser?.created_at || client.created_at || null,
                        createIfMissing: false,
                    });
                } catch {
                    access = {
                        accessGranted: false,
                        isPaid: false,
                        isTrial: true,
                        trialExpired: true,
                        daysRemaining: 0,
                        hoursRemaining: 0,
                        trialEndsAt: null,
                        planName: "ORVA 7-Day Free Trial",
                    };
                }
                const promptMeta = authUser?.app_metadata?.prompt_studio_usage || {};
                return {
                    id: client.id,
                    name: client.name || authUser?.email?.split("@")[0] || "Business Owner",
                    email: authUser?.email || (String(client.name || "").includes("@") ? client.name : ""),
                    joined_at: authUser?.created_at || client.created_at || null,
                    businessProEnabled: Boolean(authUser?.app_metadata?.business_pro_enabled),
                    aiBonusCredits: Math.max(0, Number(promptMeta.bonus_credits || 0)),
                    aiTrialUsed: Math.max(0, Number(promptMeta.trial_used || 0)),
                    ...access,
                };
            })
        );

        return NextResponse.json({ clients: items });
    } catch (err) {
        return NextResponse.json({ error: err?.message || "Could not load business owner trials." }, { status: 500 });
    }
}

export async function POST(request) {
    const auth = await requireAdmin(request);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const { supabase } = auth;
    const body = await request.json().catch(() => ({}));
    const clientId = String(body.clientId || "").trim();
    const action = String(body.action || "").trim();
    const durationDays = Number(body.durationDays || 30);

    if (!clientId) return NextResponse.json({ error: "clientId is required." }, { status: 400 });

    const today = istTodayISO();
    const packages = await fetchPackages(supabase);
    const paidPackage = packages.find((p) => p.slug === "initial-setup" && p.id !== "initial-setup")
        || packages.find((p) => p.slug !== "free-trial" && Number(p.price_amount || 0) > 0 && p.id !== p.slug)
        || null;
    const trialPackage = packages.find((p) => p.slug === "free-trial" && p.id !== "free-trial") || null;

    if (action === "activate_paid") {
        // Mark older active rows expired so the new active paid row is clean
        await supabase
            .from("subscriptions")
            .update({ status: "expired" })
            .eq("client_id", clientId)
            .eq("status", "active");

        const endDate = durationDays > 0
            ? toISTISOString(new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000)).slice(0, 10)
            : null;

        const { data, error } = await supabase
            .from("subscriptions")
            .insert({
                client_id: clientId,
                package_id: paidPackage?.id || null,
                status: "active",
                start_date: today,
                end_date: endDate,
            })
            .select("*")
            .single();

        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        return NextResponse.json({ message: "Paid access activated for business owner.", subscription: data });
    }

    if (action === "extend_trial") {
        const extraDays = Math.max(1, Math.min(30, Number(body.extraDays || 7)));
        const newEndDate = toISTISOString(new Date(Date.now() + extraDays * 24 * 60 * 60 * 1000)).slice(0, 10);

        await supabase
            .from("subscriptions")
            .update({ status: "expired" })
            .eq("client_id", clientId)
            .eq("status", "active");

        const { data, error } = await supabase
            .from("subscriptions")
            .insert({
                client_id: clientId,
                package_id: trialPackage?.id || null,
                status: "active",
                start_date: today,
                end_date: newEndDate,
            })
            .select("*")
            .single();

        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        return NextResponse.json({ message: `Trial extended by ${extraDays} days.`, subscription: data });
    }

    if (action === "expire_access") {
        const { error } = await supabase
            .from("subscriptions")
            .update({ status: "expired" })
            .eq("client_id", clientId)
            .eq("status", "active");

        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        return NextResponse.json({ message: "Account access paused / marked expired." });
    }

    if (action === "enable_business_pro" || action === "disable_business_pro") {
        const enabled = action === "enable_business_pro";
        const { data: userLookup, error: lookupError } = await supabase.auth.admin.getUserById(clientId);
        if (lookupError || !userLookup?.user) {
            return NextResponse.json({ error: lookupError?.message || "Could not find this business owner account." }, { status: 404 });
        }
        const existingMeta = userLookup.user.app_metadata || {};
        const { error: updateError } = await supabase.auth.admin.updateUserById(clientId, {
            app_metadata: {
                ...existingMeta,
                business_pro_enabled: enabled,
                business_pro_updated_at: toISTISOString(new Date()),
            },
        });
        if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500 });
        return NextResponse.json({
            message: enabled
                ? "Business Pro Studio enabled for this client! They can now see and use it in their dashboard."
                : "Business Pro Studio access removed for this client.",
            businessProEnabled: enabled,
        });
    }

    if (action === "grant_ai_credits") {
        const addCredits = Math.max(1, Math.min(500, Number(body.credits || 30)));
        const { data: userLookup, error: lookupError } = await supabase.auth.admin.getUserById(clientId);
        if (lookupError || !userLookup?.user) {
            return NextResponse.json({ error: lookupError?.message || "Could not find this business owner account." }, { status: 404 });
        }
        const existingMeta = userLookup.user.app_metadata || {};
        const prevUsage = existingMeta.prompt_studio_usage || {};
        const nextBonus = Math.max(0, Number(prevUsage.bonus_credits || 0)) + addCredits;
        const { error: updateError } = await supabase.auth.admin.updateUserById(clientId, {
            app_metadata: {
                ...existingMeta,
                prompt_studio_usage: {
                    ...prevUsage,
                    bonus_credits: nextBonus,
                    updated_at: toISTISOString(new Date()),
                },
            },
        });
        if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500 });
        return NextResponse.json({
            message: `Added +${addCredits} AI Studio credits (Bonus balance: ${nextBonus}).`,
            aiBonusCredits: nextBonus,
        });
    }

    if (action === "delete_user") {
        if (clientId === auth.user.id) {
            return NextResponse.json({ error: "You cannot delete your own admin account." }, { status: 400 });
        }
        const targetRole = await getUserRole(supabase, clientId);
        if (targetRole === "admin") {
            return NextResponse.json({ error: "Admin accounts cannot be deleted from here." }, { status: 403 });
        }

        // Clean up user data across client tables safely before deleting the auth account
        const clientIdTables = [
            "subscriptions",
            "reels",
            "campaigns",
            "campaign_items",
            "social_exports",
            "inventory_logs",
            "update_tasks",
            "client_applications",
            "products",
            "business_profiles",
            "business_pro_bills",
            "business_pro_customers",
        ];
        for (const table of clientIdTables) {
            try {
                await supabase.from(table).delete().eq("client_id", clientId);
            } catch {}
            try {
                await supabase.from(table).delete().eq("user_id", clientId);
            } catch {}
        }
        try {
            await supabase.from("social_connections").delete().eq("user_id", clientId);
        } catch {}
        try {
            await supabase.from("users").delete().eq("id", clientId);
        } catch {}

        const { error: deleteAuthError } = await supabase.auth.admin.deleteUser(clientId);
        if (deleteAuthError && !/not found/i.test(deleteAuthError.message || "")) {
            return NextResponse.json({ error: deleteAuthError.message || "Could not remove user from auth." }, { status: 500 });
        }

        return NextResponse.json({ message: "User account and trial data permanently removed." });
    }

    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
