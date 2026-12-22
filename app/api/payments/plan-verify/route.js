import { NextResponse } from "next/server";
import { Resend } from "resend";
import { BRAND } from "../../../../config/branding";
import { getOrvaPaidPlan } from "../../../lib/planCatalog";
import { formatINR } from "../../../lib/pricing";
import { verifyRazorpaySignature } from "../../../lib/razorpay";
import { fetchPackages } from "../../../lib/onboarding";
import { istTodayISO, toISTISOString } from "../../../lib/istDate";
import {
    createSupabaseServiceRole,
    getAuthenticatedUser,
    getBearerToken,
    hasSupabaseServiceRoleKey,
} from "../../../lib/supabaseServer";

export const runtime = "nodejs";

function clean(v = "", max = 160) {
    return String(v || "").trim().slice(0, max);
}

async function sendReceiptEmails({ customerEmail, customerName, customerPhone, plan, paymentId, receiptNumber, validUntil }) {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) return { sent: false, reason: "RESEND_API_KEY not configured" };

    const resend = new Resend(apiKey);
    const fromEmail = process.env.RESEND_FROM_EMAIL || `${BRAND.name} <onboarding@resend.dev>`;
    const adminEmail = process.env.IKIGAI_SUPPORT_EMAIL || BRAND.supportEmail;

    const htmlBody = `
      <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#f8fafc;color:#0f172a;border-radius:16px;">
        <h2 style="margin:0 0 8px;color:#1b4fd8;">Payment Confirmed — ${BRAND.name}</h2>
        <p style="margin:0 0 18px;font-size:14px;color:#475569;">Thank you, ${customerName || "Business Owner"}! Your payment has been verified and your plan is active.</p>
        <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:16px;font-size:14px;line-height:1.7;">
          <div><strong>Receipt No:</strong> ${receiptNumber}</div>
          <div><strong>Plan:</strong> ${plan.name} (${plan.periodLabel})</div>
          <div><strong>Amount Paid:</strong> ${formatINR(plan.amountInr)} (All-inclusive)</div>
          <div><strong>Razorpay Payment ID:</strong> ${paymentId}</div>
          ${validUntil ? `<div><strong>Active Until:</strong> ${validUntil}</div>` : ""}
        </div>
        <p style="margin:18px 0 0;font-size:13px;color:#475569;">
          Open your dashboard now at <a href="https://www.orva.digital/dashboard" style="color:#1b4fd8;font-weight:700;">https://www.orva.digital/dashboard</a>.<br/>
          Need help? WhatsApp ORVA Support at +91 92813 07982.
        </p>
      </div>
    `;

    try {
        if (customerEmail) {
            await resend.emails.send({
                from: fromEmail,
                to: customerEmail,
                subject: `${BRAND.name} Payment Receipt — ${plan.name} (${receiptNumber})`,
                html: htmlBody,
            });
        }
        if (adminEmail) {
            await resend.emails.send({
                from: fromEmail,
                to: adminEmail,
                subject: `[New Paid Plan] ${plan.name} (${formatINR(plan.amountInr)}) — ${customerEmail}`,
                html: `<p><strong>Customer:</strong> ${customerName} (${customerEmail}, ${customerPhone || "N/A"})</p><p><strong>Plan:</strong> ${plan.name} — ${formatINR(plan.amountInr)}</p><p><strong>Payment ID:</strong> ${paymentId}</p><p><strong>Receipt:</strong> ${receiptNumber}</p>`,
            });
        }
        return { sent: true };
    } catch (err) {
        console.warn("Could not send Razorpay receipt email:", err?.message || err);
        return { sent: false };
    }
}

export async function POST(request) {
    try {
        const body = await request.json().catch(() => ({}));
        const plan = getOrvaPaidPlan(body.planSlug || body.plan_slug);
        const orderId = clean(body.razorpay_order_id, 120);
        const paymentId = clean(body.razorpay_payment_id, 120);
        const signature = clean(body.razorpay_signature, 200);
        const customerEmail = clean(body.customerEmail || "", 160).toLowerCase();
        const customerName = clean(body.customerName || "", 120);
        const customerPhone = clean(body.customerPhone || "", 24);

        if (!plan || !orderId || !paymentId || !signature) {
            return NextResponse.json({ error: "Missing Razorpay payment verification details." }, { status: 400 });
        }

        const verified = verifyRazorpaySignature({ orderId, paymentId, signature });
        if (!verified) {
            return NextResponse.json({ error: "Payment signature verification failed." }, { status: 400 });
        }

        const receiptNumber = `ORVA-${Date.now().toString(36).toUpperCase()}`;
        const today = istTodayISO();
        const endDate = toISTISOString(
            new Date(Date.now() + plan.durationDays * 24 * 60 * 60 * 1000)
        ).slice(0, 10);

        let user = null;
        const token = getBearerToken(request);
        if (token) {
            const auth = await getAuthenticatedUser(request);
            if (!auth.error && auth.user) user = auth.user;
        }

        let activated = false;
        let businessProUnlocked = false;
        let targetUserId = user?.id || null;

        if (hasSupabaseServiceRoleKey()) {
            const supabase = createSupabaseServiceRole();

            // If user paid while logged out, try matching their Supabase Auth account by email
            if (!targetUserId && customerEmail) {
                try {
                    const { data: listData } = await supabase.auth.admin.listUsers({ perPage: 500 });
                    const matched = (listData?.users || []).find(
                        (u) => String(u.email || "").toLowerCase() === customerEmail
                    );
                    if (matched) targetUserId = matched.id;
                } catch {}
            }

            if (targetUserId) {
                const packages = await fetchPackages(supabase).catch(() => []);
                const matchedPkg =
                    packages.find((p) => p.slug === plan.slug && p.id !== p.slug) ||
                    packages.find((p) => p.slug === "initial-setup" && p.id !== "initial-setup") ||
                    packages.find((p) => p.slug !== "free-trial" && Number(p.price_amount || 0) > 0 && p.id !== p.slug) ||
                    null;

                // Expire previous active trial/subscription rows and insert the new active paid subscription
                await supabase
                    .from("subscriptions")
                    .update({ status: "expired" })
                    .eq("client_id", targetUserId)
                    .eq("status", "active");

                const { error: subError } = await supabase.from("subscriptions").insert({
                    client_id: targetUserId,
                    package_id: matchedPkg?.id || null,
                    status: "active",
                    start_date: today,
                    end_date: endDate,
                });

                if (!subError) activated = true;

                // Update auth app_metadata with paid plan info + Business Pro unlock if applicable
                try {
                    const { data: fresh } = await supabase.auth.admin.getUserById(targetUserId);
                    const existingMeta = fresh?.user?.app_metadata || {};
                    const nextMeta = {
                        ...existingMeta,
                        paid_plan_slug: plan.slug,
                        paid_plan_name: plan.name,
                        paid_plan_until: endDate,
                        last_razorpay_payment_id: paymentId,
                        ...(plan.unlocksBusinessPro ? { business_pro_enabled: true } : {}),
                    };
                    await supabase.auth.admin.updateUserById(targetUserId, {
                        app_metadata: nextMeta,
                    });
                    if (plan.unlocksBusinessPro) businessProUnlocked = true;
                } catch (metaErr) {
                    console.warn("Could not update app_metadata after payment:", metaErr?.message || metaErr);
                }
            }

            // Record verified payment in payments table (best-effort)
            try {
                await supabase.from("payments").insert([
                    {
                        task_id: `plan_${plan.slug}_${targetUserId || "guest"}`,
                        razorpay_order_id: orderId,
                        razorpay_payment_id: paymentId,
                        invoice_number: receiptNumber,
                        base_amount: plan.amountInr,
                        amount: plan.amountInr,
                        gst_amount: 0,
                        platform_fee: 0,
                        total_amount: plan.amountInr,
                        status: "paid",
                    },
                ]);
            } catch (payInsertErr) {
                console.warn("Optional payments log skipped:", payInsertErr?.message || payInsertErr);
            }
        }

        await sendReceiptEmails({
            customerEmail: customerEmail || user?.email || "",
            customerName: customerName || user?.user_metadata?.full_name || "Business Owner",
            customerPhone,
            plan,
            paymentId,
            receiptNumber,
            validUntil: endDate,
        });

        return NextResponse.json({
            success: true,
            activated,
            businessProUnlocked,
            receiptNumber,
            paymentId,
            planSlug: plan.slug,
            planName: plan.name,
            amountInr: plan.amountInr,
            validUntil: endDate,
            message: activated
                ? `Payment verified! Your ${plan.name} plan is now active until ${endDate}.`
                : `Payment verified (${receiptNumber})! Sign in with ${customerEmail} or WhatsApp ORVA Admin with your receipt to link your account.`,
        });
    } catch (error) {
        return NextResponse.json(
            { error: error?.message || "Could not verify Razorpay payment." },
            { status: 500 }
        );
    }
}
