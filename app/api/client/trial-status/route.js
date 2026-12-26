import { NextResponse } from "next/server";
import { BRAND } from "../../../../config/branding";
import { evaluateClientAccess, getUserRole } from "../../../lib/onboarding";
import { createSupabaseServiceRole, getAuthenticatedUser, hasSupabaseServiceRoleKey } from "../../../lib/supabaseServer";

export async function GET(request) {
    const { user, error: authError } = await getAuthenticatedUser(request);
    if (authError || !user) {
        return NextResponse.json({ error: authError || "Not authenticated." }, { status: 401 });
    }

    const adminContact = {
        email: process.env.IKIGAI_SUPPORT_EMAIL || BRAND.supportEmail,
        phone: process.env.IKIGAI_SUPPORT_PHONE || "+91 92813 07982",
        whatsappUrl: "https://wa.me/919281307982?text=Hi%20ORVA%20Admin%2C%20my%207-day%20free%20trial%20has%20ended%20and%20I%20would%20like%20to%20complete%20payment%20to%20activate%20my%20account.",
    };

    if (!hasSupabaseServiceRoleKey()) {
        // Fallback when running locally without service role key: enforce 7-day window from auth user created_at
        const createdMs = new Date(user.created_at || Date.now()).getTime();
        const trialEndsAtMs = createdMs + 7 * 24 * 60 * 60 * 1000;
        const expired = Date.now() >= trialEndsAtMs;
        const remainingMs = Math.max(0, trialEndsAtMs - Date.now());
        const daysRemaining = Math.floor(remainingMs / (24 * 60 * 60 * 1000));
        const hoursRemaining = Math.max(0, Math.ceil((remainingMs - daysRemaining * 24 * 60 * 60 * 1000) / (60 * 60 * 1000)));
        return NextResponse.json({
            accessGranted: !expired,
            isPaid: false,
            isTrial: true,
            trialExpired: expired,
            daysRemaining,
            hoursRemaining,
            registeredAt: new Date(createdMs).toISOString(),
            trialEndsAt: new Date(trialEndsAtMs).toISOString(),
            planName: "ORVA 7-Day Free Trial",
            businessProEnabled: Boolean(user?.app_metadata?.business_pro_enabled),
            adminContact,
        });
    }

    const supabase = createSupabaseServiceRole();
    const role = await getUserRole(supabase, user.id);

    if (role === "admin" || role === "partner") {
        return NextResponse.json({
            accessGranted: true,
            isPaid: true,
            isTrial: false,
            trialExpired: false,
            daysRemaining: null,
            hoursRemaining: null,
            trialEndsAt: null,
            planName: role === "admin" ? "ORVA Admin" : "ORVA Specialist",
            businessProEnabled: role === "admin",
            role,
            adminContact,
        });
    }

    const [access, freshAuthUser] = await Promise.all([
        evaluateClientAccess(supabase, user.id, {
            email: user.email || null,
            userCreatedAt: user.created_at || null,
            createIfMissing: true,
        }),
        supabase.auth.admin.getUserById(user.id).catch(() => ({ data: { user: null } })),
    ]);

    const appMeta = freshAuthUser?.data?.user?.app_metadata || user?.app_metadata || {};
    const businessProEnabled = Boolean(appMeta.business_pro_enabled);

    return NextResponse.json({
        accessGranted: access.accessGranted,
        isPaid: access.isPaid,
        isTrial: access.isTrial,
        trialExpired: access.trialExpired,
        daysRemaining: access.daysRemaining,
        hoursRemaining: access.hoursRemaining,
        registeredAt: access.registeredAt || user.created_at || null,
        trialEndsAt: access.trialEndsAt,
        planName: access.planName,
        businessProEnabled,
        role: "client",
        adminContact,
    });
}
