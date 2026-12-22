"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, CreditCard, Loader2, ShieldCheck, X } from "lucide-react";
import { supabase } from "../app/lib/supabase";
import { getOrvaPaidPlan } from "../app/lib/planCatalog";
import { formatINR } from "../app/lib/pricing";

function loadRazorpaySdk() {
    return new Promise((resolve) => {
        if (typeof window === "undefined") {
            resolve(false);
            return;
        }
        if (window.Razorpay) {
            resolve(true);
            return;
        }
        const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
        if (existing) {
            existing.addEventListener("load", () => resolve(true));
            existing.addEventListener("error", () => resolve(false));
            return;
        }
        const script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        script.async = true;
        script.onload = () => resolve(true);
        script.onerror = () => resolve(false);
        document.body.appendChild(script);
    });
}

export function RazorpayPlanCheckoutButton({
    planSlug,
    label = "Pay Now (UPI / Card)",
    className = "orva-liquid-pill-btn inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full py-3.5 text-sm font-extrabold",
    onSuccess,
}) {
    const router = useRouter();
    const plan = getOrvaPaidPlan(planSlug);

    const [loading, setLoading] = useState(false);
    const [showGuestModal, setShowGuestModal] = useState(false);
    const [guestName, setGuestName] = useState("");
    const [guestEmail, setGuestEmail] = useState("");
    const [guestPhone, setGuestPhone] = useState("");
    const [error, setError] = useState("");
    const [successReceipt, setSuccessReceipt] = useState(null);

    if (!plan) return null;

    async function launchCheckout({ name = "", email = "", phone = "", accessToken = "" } = {}) {
        setLoading(true);
        setError("");

        try {
            const sdkReady = await loadRazorpaySdk();
            if (!sdkReady || !window.Razorpay) {
                throw new Error("Could not load Razorpay Checkout. Please check your internet connection.");
            }

            const orderRes = await fetch("/api/payments/plan-order", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
                },
                body: JSON.stringify({
                    planSlug: plan.slug,
                    customerName: name,
                    customerEmail: email,
                    customerPhone: phone,
                }),
            });

            const orderData = await orderRes.json().catch(() => ({}));
            if (!orderRes.ok || !orderData?.order?.id) {
                throw new Error(orderData.error || "Could not create Razorpay payment order.");
            }

            setShowGuestModal(false);

            const options = {
                key: orderData.razorpay_key_id,
                amount: orderData.order.amount,
                currency: orderData.order.currency || "INR",
                name: "ORVA",
                description: `${plan.name} (${plan.periodLabel})`,
                image: `${window.location.origin}/icons/orva-alpha-icon-192.png`,
                order_id: orderData.order.id,
                prefill: {
                    name: orderData.prefill?.name || name,
                    email: orderData.prefill?.email || email,
                    contact: orderData.prefill?.contact || phone,
                },
                theme: {
                    color: "#1b4fd8",
                },
                modal: {
                    ondismiss: () => {
                        setLoading(false);
                    },
                },
                handler: async (response) => {
                    try {
                        const verifyRes = await fetch("/api/payments/plan-verify", {
                            method: "POST",
                            headers: {
                                "Content-Type": "application/json",
                                ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
                            },
                            body: JSON.stringify({
                                planSlug: plan.slug,
                                razorpay_order_id: response.razorpay_order_id,
                                razorpay_payment_id: response.razorpay_payment_id,
                                razorpay_signature: response.razorpay_signature,
                                customerName: orderData.prefill?.name || name,
                                customerEmail: orderData.prefill?.email || email,
                                customerPhone: orderData.prefill?.contact || phone,
                            }),
                        });

                        const verifyData = await verifyRes.json().catch(() => ({}));
                        if (!verifyRes.ok || !verifyData.success) {
                            throw new Error(verifyData.error || "Payment verification failed.");
                        }

                        setSuccessReceipt(verifyData);
                        setLoading(false);
                        if (typeof onSuccess === "function") {
                            onSuccess(verifyData);
                        }
                    } catch (verifyErr) {
                        setError(verifyErr?.message || "Payment verification error.");
                        setLoading(false);
                    }
                },
            };

            const rzp = new window.Razorpay(options);
            rzp.on("payment.failed", (resp) => {
                setError(resp?.error?.description || "Payment was not completed. Please try again.");
                setLoading(false);
            });
            rzp.open();
        } catch (err) {
            setError(err?.message || "Unable to open Razorpay Checkout.");
            setLoading(false);
        }
    }

    async function handleClick() {
        setError("");
        try {
            const { data: sessionData } = await supabase.auth.getSession();
            const session = sessionData?.session;
            if (session?.user?.email) {
                await launchCheckout({
                    name: session.user.user_metadata?.full_name || session.user.user_metadata?.name || "",
                    email: session.user.email,
                    phone: session.user.user_metadata?.phone || "",
                    accessToken: session.access_token || "",
                });
                return;
            }
        } catch {
            // fall back to guest modal
        }
        setShowGuestModal(true);
    }

    async function handleGuestSubmit(e) {
        e.preventDefault();
        if (!guestEmail.trim() || !/^\S+@\S+\.\S+$/.test(guestEmail.trim())) {
            setError("Please enter a valid email address.");
            return;
        }
        await launchCheckout({
            name: guestName.trim(),
            email: guestEmail.trim(),
            phone: guestPhone.trim(),
        });
    }

    return (
        <>
            <button
                type="button"
                onClick={handleClick}
                disabled={loading}
                className={className}
            >
                {loading ? (
                    <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Opening Razorpay...
                    </>
                ) : (
                    <>
                        <CreditCard className="h-4 w-4" />
                        <span>{label}</span>
                        <ArrowRight className="h-4 w-4" />
                    </>
                )}
            </button>

            {error && !showGuestModal ? (
                <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                    {error}
                </p>
            ) : null}

            {/* Guest Details Modal before opening Razorpay */}
            {showGuestModal ? (
                <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
                    <div className="relative w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl">
                        <button
                            type="button"
                            onClick={() => {
                                setShowGuestModal(false);
                                setError("");
                            }}
                            className="absolute right-4 top-4 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                            aria-label="Close"
                        >
                            <X className="h-4 w-4" />
                        </button>

                        <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Secure Razorpay Checkout
                        </span>
                        <h3 className="mt-3 text-xl font-bold text-slate-950">
                            {plan.name} — {formatINR(plan.amountInr)}
                        </h3>
                        <p className="mt-1 text-xs leading-5 text-slate-500">
                            All-inclusive ({plan.periodLabel}). Enter your ORVA account email so we auto-activate your plan right after payment.
                        </p>

                        <form onSubmit={handleGuestSubmit} className="mt-5 space-y-3.5">
                            <div>
                                <label className="mb-1 block text-xs font-bold text-slate-600">
                                    Your Name / Business Name
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={guestName}
                                    onChange={(e) => setGuestName(e.target.value)}
                                    placeholder="e.g., Apex Hardware Showroom"
                                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-bold text-slate-600">
                                    Account Email (for instant unlock &amp; receipt)
                                </label>
                                <input
                                    type="email"
                                    required
                                    value={guestEmail}
                                    onChange={(e) => setGuestEmail(e.target.value)}
                                    placeholder="you@yourbusiness.com"
                                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-bold text-slate-600">
                                    WhatsApp / Mobile Number
                                </label>
                                <input
                                    type="tel"
                                    required
                                    value={guestPhone}
                                    onChange={(e) => setGuestPhone(e.target.value)}
                                    placeholder="e.g., 9876543210"
                                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                                />
                            </div>

                            {error ? (
                                <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                                    {error}
                                </p>
                            ) : null}

                            <button
                                type="submit"
                                disabled={loading}
                                className="orva-liquid-pill-btn flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl text-sm font-bold"
                            >
                                {loading ? (
                                    <>
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                        Connecting to Razorpay...
                                    </>
                                ) : (
                                    <>
                                        Pay {formatINR(plan.amountInr)} via UPI / Card
                                        <ArrowRight className="h-4 w-4" />
                                    </>
                                )}
                            </button>
                            <p className="text-center text-[11px] text-slate-400">
                                Powered by Razorpay · UPI, GPay, PhonePe, Cards &amp; Netbanking
                            </p>
                        </form>
                    </div>
                </div>
            ) : null}

            {/* Payment Verified Confirmation Modal */}
            {successReceipt ? (
                <div className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
                    <div className="w-full max-w-md rounded-3xl border border-emerald-200 bg-white p-7 text-center text-slate-900 shadow-2xl">
                        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                            <CheckCircle2 className="h-9 w-9" />
                        </div>
                        <h3 className="mt-4 text-2xl font-bold text-slate-950">Payment Successful!</h3>
                        <p className="mt-2 text-sm leading-6 text-slate-600">{successReceipt.message}</p>

                        <div className="mt-4 space-y-1.5 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left text-xs">
                            <div className="flex justify-between">
                                <span className="text-slate-500">Receipt No</span>
                                <span className="font-bold text-slate-900">{successReceipt.receiptNumber}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-slate-500">Plan</span>
                                <span className="font-bold text-slate-900">{successReceipt.planName}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-slate-500">Amount Paid</span>
                                <span className="font-bold text-emerald-700">{formatINR(successReceipt.amountInr)}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-slate-500">Active Until</span>
                                <span className="font-bold text-slate-900">{successReceipt.validUntil}</span>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={() => {
                                setSuccessReceipt(null);
                                router.push(
                                    successReceipt.businessProUnlocked
                                        ? "/dashboard/business-pro"
                                        : "/dashboard"
                                );
                            }}
                            className="orva-liquid-pill-btn mt-5 flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl text-sm font-bold"
                        >
                            Open Your ORVA Dashboard
                            <ArrowRight className="h-4 w-4" />
                        </button>
                    </div>
                </div>
            ) : null}
        </>
    );
}
