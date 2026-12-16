import { supabase } from "./supabase";

export function normalizeRole(role) {
    const value = role?.toLowerCase();

    if (value === "admin") return "admin";
    if (value === "worker" || value === "partner") return "partner";

    return "client";
}

export function dashboardForRole(role) {
    const normalizedRole = normalizeRole(role);

    if (normalizedRole === "admin") return "/admin/orders";
    if (normalizedRole === "partner") return "/partner/tasks";

    return "/dashboard";
}

function withFallbackTimeout(promise, timeoutMs, fallback) {
    return Promise.race([
        promise,
        new Promise((resolve) => {
            setTimeout(() => resolve(fallback), timeoutMs);
        }),
    ]);
}

export async function getUserRole(userId) {
    if (!userId) return "client";

    try {
        // 1. Check signed Supabase Auth session metadata first (instant, immune to RLS/timeouts)
        const { data: sessionData } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
        const authUser = sessionData?.session?.user;
        if (authUser && authUser.id === userId) {
            const metaRole = authUser.app_metadata?.role || authUser.user_metadata?.role;
            if (metaRole) {
                return normalizeRole(metaRole);
            }
        }

        // 2. Query public.users table with generous timeout
        const { data, error } = await withFallbackTimeout(
            supabase
                .from("users")
                .select("role")
                .eq("id", userId)
                .maybeSingle(),
            5000,
            { data: null, error: null }
        );

        if (error) {
            console.warn("Could not load user role.", error.message);
        }
        if (data?.role) {
            return normalizeRole(data.role);
        }

        // 3. Server-verified fallback via /api/client/trial-status (uses service role key)
        const token = sessionData?.session?.access_token;
        if (token) {
            const res = await withFallbackTimeout(
                fetch("/api/client/trial-status", {
                    headers: { Authorization: `Bearer ${token}` },
                    cache: "no-store",
                }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
                4000,
                null
            );
            if (res?.role) {
                return normalizeRole(res.role);
            }
        }

        return "client";
    } catch (error) {
        console.warn("Could not fetch user role.", error?.message || error);
        return "client";
    }
}
