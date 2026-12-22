import { NextResponse } from "next/server";
import { amountToPaise } from "../../../lib/pricing";
import { getOrvaPaidPlan } from "../../../lib/planCatalog";
import { createRazorpayOrder, getRazorpayCredentials } from "../../../lib/razorpay";
import { getAuthenticatedUser, getBearerToken } from "../../../lib/supabaseServer";

export const runtime = "nodejs";

function clean(v = "", max = 160) {
    return String(v || "").trim().slice(0, max);
}

export async function POST(request) {
    try {
        const body = await request.json().catch(() => ({}));
        const plan = getOrvaPaidPlan(body.planSlug || body.plan_slug);
        if (!plan) {
            return NextResponse.json({ error: "Invalid ORVA plan selected." }, { status: 400 });
        }

        let user = null;
        const token = getBearerToken(request);
        if (token) {
            const auth = await getAuthenticatedUser(request);
            if (!auth.error && auth.user) user = auth.user;
        }

        const customerEmail = clean(body.customerEmail || user?.email || "", 160).toLowerCase();
        const customerName = clean(
            body.customerName ||
                user?.user_metadata?.full_name ||
                user?.user_metadata?.name ||
                (customerEmail ? customerEmail.split("@")[0] : "ORVA Customer"),
            120
        );
        const customerPhone = clean(body.customerPhone || user?.user_metadata?.phone || "", 20).replace(/[^\d+]/g, "");

        if (!customerEmail || !/^\S+@\S+\.\S+$/.test(customerEmail)) {
            return NextResponse.json(
                { error: "Please enter a valid email address so we can activate your account and email your receipt." },
                { status: 400 }
            );
        }

        const { keyId } = getRazorpayCredentials();
        const isTestMode = keyId.startsWith("rzp_test_");

        const receiptId = `orva_${plan.slug.slice(0, 10)}_${Date.now().toString(36)}`.slice(0, 40);
        const order = await createRazorpayOrder({
            amount: amountToPaise(plan.amountInr),
            receipt: receiptId,
            notes: {
                plan_slug: plan.slug,
                plan_name: plan.name,
                amount_inr: String(plan.amountInr),
                user_id: user?.id || "",
                customer_email: customerEmail,
                customer_name: customerName,
                customer_phone: customerPhone,
                mode: isTestMode ? "test" : "live",
            },
        });

        return NextResponse.json({
            ok: true,
            order,
            plan,
            razorpay_key_id: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || keyId,
            isTestMode,
            prefill: {
                name: customerName,
                email: customerEmail,
                contact: customerPhone,
            },
        });
    } catch (error) {
        return NextResponse.json(
            { error: error?.message || "Could not start Razorpay checkout right now." },
            { status: 500 }
        );
    }
}
