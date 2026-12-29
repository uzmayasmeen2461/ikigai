"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
    AlertTriangle,
    ArrowRight,
    Camera,
    Check,
    CheckCircle2,
    Compass,
    Copy,
    Download,
    ExternalLink,
    MoreVertical,
    PlusSquare,
    Share,
    ShieldCheck,
    Smartphone,
    Sparkles,
    X,
    Zap,
} from "lucide-react";
import { OrvaCosmicGlacierBackdrop } from "./OrvaCosmicGlacierBackdrop";

const PLAY_STORE_URL = String(process.env.NEXT_PUBLIC_PLAY_STORE_URL || "").trim();
const DIRECT_APK_URL = String(process.env.NEXT_PUBLIC_ANDROID_APK_URL || "").trim();

function detectClientEnv() {
    if (typeof window === "undefined") {
        return {
            os: "desktop",
            isStandalone: false,
            isInAppBrowser: false,
            isOemAndroidBrowser: false,
            browserLabel: "",
            isIosNonSafari: false,
        };
    }

    const ua = window.navigator.userAgent || "";
    const isIpadOs =
        window.navigator.platform === "MacIntel" && (window.navigator.maxTouchPoints || 0) > 1;
    const isIos = /iphone|ipad|ipod/i.test(ua) || isIpadOs;
    const isAndroid = /android/i.test(ua);
    const isStandalone =
        window.matchMedia?.("(display-mode: standalone)")?.matches ||
        window.navigator.standalone === true ||
        Boolean(window.Capacitor?.isNativePlatform?.());

    const isInAppBrowser =
        /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|LinkedInApp|Line\/|Twitter|Snapchat/i.test(ua);
    const isIosNonSafari = isIos && /CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);

    let browserLabel = "";
    if (/HeyTapBrowser|OppoBrowser/i.test(ua)) {
        browserLabel = "Oppo / Realme Browser";
    } else if (/VivoBrowser/i.test(ua)) {
        browserLabel = "Vivo Browser";
    } else if (/MiuiBrowser|XiaoMi\/MiuiBrowser/i.test(ua)) {
        browserLabel = "Mi Browser";
    } else if (/UCBrowser/i.test(ua)) {
        browserLabel = "UC Browser";
    } else if (/SamsungBrowser/i.test(ua)) {
        browserLabel = "Samsung Internet";
    } else if (/OPR\/|Opera|OPT\//i.test(ua)) {
        browserLabel = "Opera Browser";
    } else if (/PHX\/|DuckDuckGo/i.test(ua)) {
        browserLabel = "Built-in Browser";
    }

    const isOemAndroidBrowser = Boolean(isAndroid && browserLabel);

    return {
        os: isIos ? "ios" : isAndroid ? "android" : "desktop",
        isStandalone,
        isInAppBrowser,
        isOemAndroidBrowser,
        browserLabel,
        isIosNonSafari,
    };
}

const mobileBenefits = [
    {
        icon: Camera,
        title: "Camera & Gallery Ready",
        detail: "Snap product photos or pick videos straight from your phone gallery and crop in one tap.",
    },
    {
        icon: Zap,
        title: "Full-Screen App Experience",
        detail: "Opens from your Home Screen without browser address bars, fast and smooth on iPhone & Android.",
    },
    {
        icon: Sparkles,
        title: "All ORVA Studios Included",
        detail: "Reels, Carousels, Stories, AI Inventory, Auto-Posting, and Business Pro GST Billing in one place.",
    },
    {
        icon: ShieldCheck,
        title: "Always Up to Date",
        detail: "Every new ORVA feature appears automatically — no manual heavy updates required.",
    },
];

export function DownloadAppClient() {
    const [env, setEnv] = useState({
        os: "desktop",
        isStandalone: false,
        isInAppBrowser: false,
        isOemAndroidBrowser: false,
        browserLabel: "",
        isIosNonSafari: false,
    });
    const [installEvent, setInstallEvent] = useState(null);
    const [installed, setInstalled] = useState(false);
    const [copied, setCopied] = useState(false);
    const [showAndroidManualTip, setShowAndroidManualTip] = useState(false);
    const [showInstallModal, setShowInstallModal] = useState(false);

    useEffect(() => {
        const detected = detectClientEnv();
        setEnv(detected);
        if (detected.isStandalone) setInstalled(true);
        if (window.__orvaDeferredPrompt) {
            setInstallEvent(window.__orvaDeferredPrompt);
        }

        async function checkRelatedApps() {
            if (!navigator.getInstalledRelatedApps) return;
            const apps = await navigator.getInstalledRelatedApps().catch(() => []);
            if (apps?.length) setInstalled(true);
        }

        function onBeforeInstall(event) {
            event.preventDefault();
            window.__orvaDeferredPrompt = event;
            setInstallEvent(event);
            setShowAndroidManualTip(false);
        }

        function onGlobalReady() {
            if (window.__orvaDeferredPrompt) {
                setInstallEvent(window.__orvaDeferredPrompt);
                setShowAndroidManualTip(false);
            }
        }

        function onAppInstalled() {
            window.__orvaDeferredPrompt = null;
            setInstalled(true);
            setInstallEvent(null);
            setShowInstallModal(false);
            window.localStorage.setItem("orva-pwa-install-dismissed", "true");
        }

        checkRelatedApps();
        window.addEventListener("beforeinstallprompt", onBeforeInstall);
        window.addEventListener("orva:install-ready", onGlobalReady);
        window.addEventListener("appinstalled", onAppInstalled);
        window.addEventListener("orva:app-installed", onAppInstalled);

        return () => {
            window.removeEventListener("beforeinstallprompt", onBeforeInstall);
            window.removeEventListener("orva:install-ready", onGlobalReady);
            window.removeEventListener("appinstalled", onAppInstalled);
            window.removeEventListener("orva:app-installed", onAppInstalled);
        };
    }, []);

    function openInAndroidChrome() {
        const hostPath =
            typeof window !== "undefined"
                ? `${window.location.host}/download`
                : "www.orva.digital/download";
        const fallbackUrl = encodeURIComponent(`https://${hostPath}`);
        window.location.href = `intent://${hostPath}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${fallbackUrl};end`;
    }

    async function handleInstantInstall() {
        const promptEvt = installEvent || (typeof window !== "undefined" ? window.__orvaDeferredPrompt : null);
        if (promptEvt) {
            try {
                promptEvt.prompt();
                const choice = await promptEvt.userChoice.catch(() => null);
                window.__orvaDeferredPrompt = null;
                setInstallEvent(null);
                if (choice?.outcome === "accepted") {
                    setInstalled(true);
                    setShowInstallModal(false);
                    return;
                }
            } catch {
                // Fall through to visible modal guide
            }
        }
        setShowAndroidManualTip(true);
        setShowInstallModal(true);
    }

    async function copyDownloadLink() {
        const url =
            typeof window !== "undefined"
                ? `${window.location.origin}/download`
                : "https://www.orva.digital/download";
        try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2400);
        } catch {
            setCopied(false);
        }
    }

    const isIos = env.os === "ios";
    const isAndroid = env.os === "android";

    return (
        <main className="min-h-screen bg-[var(--page)] pb-20">
            {/* Hero Banner */}
            <section className="relative overflow-hidden bg-[#0c1626] px-5 pb-14 pt-12 text-white sm:px-8 sm:pt-16">
                <OrvaCosmicGlacierBackdrop variant="dark" />
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -left-24 top-0 h-72 w-72 rounded-full bg-blue-500/20 blur-3xl"
                />
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-20 bottom-0 h-80 w-80 rounded-full bg-cyan-400/15 blur-3xl"
                />

                <div className="relative mx-auto max-w-4xl text-center">
                    <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center overflow-hidden rounded-[22px] border border-white/20 bg-white/10 shadow-2xl shadow-blue-900/50">
                        <Image
                            src="/icons/orva-alpha-icon-192.png"
                            alt="ORVA App Icon"
                            width={80}
                            height={80}
                            className="h-full w-full object-cover"
                            priority
                        />
                    </div>

                    <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/30 bg-sky-400/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-sky-300">
                        <Smartphone className="h-3.5 w-3.5" />
                        iPhone &amp; Android Mobile App
                    </div>

                    <h1 className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-5xl">
                        Get the ORVA App on Your Phone
                    </h1>
                    <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-white/75 sm:text-base">
                        Install ORVA directly on your iPhone or Android device in under 15 seconds. No heavy downloads — works full-screen with instant camera upload, Reels, and Business Pro.
                    </p>

                    {installed ? (
                        <div className="mx-auto mt-7 flex max-w-md flex-col items-center gap-3 rounded-2xl border border-emerald-400/30 bg-emerald-500/15 p-5 text-emerald-100">
                            <div className="flex items-center gap-2 text-base font-semibold">
                                <CheckCircle2 className="h-5 w-5 text-emerald-300" />
                                ORVA is already installed on this device!
                            </div>
                            <Link href="/dashboard" className="btn-liquid min-h-11 px-6 text-sm">
                                Open ORVA Dashboard
                                <ArrowRight className="h-4 w-4" />
                            </Link>
                        </div>
                    ) : (
                        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                            {isAndroid && PLAY_STORE_URL ? (
                                <a
                                    href={PLAY_STORE_URL}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="btn-liquid min-h-12 px-7 text-base"
                                >
                                    <Download className="h-4 w-4" />
                                    Get ORVA on Google Play
                                </a>
                            ) : isAndroid || installEvent ? (
                                <button
                                    type="button"
                                    onClick={handleInstantInstall}
                                    className="btn-liquid min-h-12 px-7 text-base"
                                >
                                    <Download className="h-4 w-4" />
                                    Install ORVA App Now
                                </button>
                            ) : null}

                            {isAndroid && DIRECT_APK_URL ? (
                                <a
                                    href={DIRECT_APK_URL}
                                    download="ORVA-Android.apk"
                                    className="inline-flex min-h-12 items-center gap-2 rounded-full border border-emerald-400/40 bg-emerald-500/20 px-5 text-sm font-bold text-emerald-100 transition hover:bg-emerald-500/30"
                                >
                                    <Download className="h-4 w-4" />
                                    Download Direct APK
                                </a>
                            ) : null}

                            {isIos ? (
                                <a href="#iphone-guide" className="btn-liquid min-h-12 px-7 text-base">
                                    <Share className="h-4 w-4" />
                                    Install on iPhone (3 Easy Steps)
                                </a>
                            ) : null}

                            <button
                                type="button"
                                onClick={copyDownloadLink}
                                className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full border border-white/20 bg-white/10 px-5 text-sm font-semibold text-white transition hover:bg-white/15"
                            >
                                {copied ? (
                                    <>
                                        <Check className="h-4 w-4 text-emerald-300" />
                                        Link Copied!
                                    </>
                                ) : (
                                    <>
                                        <Copy className="h-4 w-4" />
                                        Copy Download Link
                                    </>
                                )}
                            </button>

                            <Link
                                href="/dashboard"
                                className="inline-flex min-h-12 items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-5 text-sm font-medium text-white/85 transition hover:bg-white/12 hover:text-white"
                            >
                                Open Web App
                                <ExternalLink className="h-4 w-4" />
                            </Link>
                        </div>
                    )}
                </div>
            </section>

            {/* In-App OR Oppo/Vivo/Redmi/Mi OEM Browser Warning for Android users */}
            {isAndroid && (env.isInAppBrowser || env.isOemAndroidBrowser) && !installed ? (
                <section className="mx-auto -mt-6 max-w-4xl px-4 sm:px-6">
                    <div className="rounded-3xl border-2 border-emerald-400/80 bg-emerald-50 p-5 text-emerald-950 shadow-xl sm:p-6">
                        <div className="flex items-start gap-3.5">
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white">
                                <AlertTriangle className="h-5 w-5" />
                            </div>
                            <div className="min-w-0 flex-1">
                                <h2 className="text-base font-bold sm:text-lg">
                                    Open in Google Chrome to Install ORVA
                                </h2>
                                <p className="mt-1 text-sm leading-6 text-emerald-900">
                                    {env.isOemAndroidBrowser ? (
                                        <>
                                            You opened this page in <strong>{env.browserLabel}</strong>. Built-in Oppo, Vivo, Redmi, and Samsung browsers often block one-tap app installs. Tap below to open in <strong>Google Chrome</strong> for instant installation.
                                        </>
                                    ) : (
                                        <>
                                            You opened this link inside WhatsApp, Instagram, or Facebook. Android only allows installing apps from <strong>Google Chrome</strong>. Tap the button below (or tap <strong>⋮ → Open in Chrome</strong>).
                                        </>
                                    )}
                                </p>
                                <div className="mt-3 flex flex-wrap items-center gap-2.5">
                                    <button
                                        type="button"
                                        onClick={openInAndroidChrome}
                                        className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-800"
                                    >
                                        <ExternalLink className="h-4 w-4" />
                                        Open in Google Chrome
                                    </button>
                                    <button
                                        type="button"
                                        onClick={copyDownloadLink}
                                        className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-300 bg-white px-4 py-2.5 text-xs font-bold text-emerald-900 transition hover:bg-emerald-100"
                                    >
                                        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                                        {copied ? "Link Copied!" : "Copy Link"}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>
            ) : null}

            {/* In-App Browser Warning for iPhone users clicking from WhatsApp/Instagram */}
            {isIos && (env.isInAppBrowser || env.isIosNonSafari) && !installed ? (
                <section className="mx-auto -mt-6 max-w-4xl px-4 sm:px-6">
                    <div className="rounded-3xl border-2 border-amber-400/70 bg-amber-50 p-5 text-amber-950 shadow-xl sm:p-6">
                        <div className="flex items-start gap-3.5">
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-500 text-white">
                                <AlertTriangle className="h-5 w-5" />
                            </div>
                            <div className="min-w-0 flex-1">
                                <h2 className="text-base font-bold sm:text-lg">
                                    {env.isInAppBrowser
                                        ? "One quick step first: Open this page in Safari"
                                        : "Switch to Safari for the best iPhone install"}
                                </h2>
                                <p className="mt-1 text-sm leading-6 text-amber-900">
                                    {env.isInAppBrowser
                                        ? "You opened ORVA inside WhatsApp, Instagram, or Facebook. Apple only allows adding apps to your iPhone Home Screen from Safari. Tap the Compass icon (bottom-right) or the ⋯ menu (top-right) and choose “Open in Safari”."
                                        : "Tap Copy Link below and open orva.digital/download in Safari, then tap Share → Add to Home Screen."}
                                </p>
                                <div className="mt-3 flex flex-wrap items-center gap-2.5">
                                    <button
                                        type="button"
                                        onClick={copyDownloadLink}
                                        className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-amber-900 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-amber-800"
                                    >
                                        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                                        {copied ? "Copied orva.digital/download" : "Copy Link for Safari"}
                                    </button>
                                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                                        <Compass className="h-4 w-4" />
                                        Look for the Safari Compass icon
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>
            ) : null}

            {/* Platform Cards: iPhone & Android side-by-side */}
            <section className="mx-auto mt-10 max-w-5xl px-4 sm:px-6">
                <div className="grid gap-6 lg:grid-cols-2">
                    {/* iPhone / iPad Card */}
                    <div
                        id="iphone-guide"
                        className={`rounded-3xl border bg-[var(--white)] p-6 shadow-[var(--shadow-soft)] sm:p-7 ${
                            isIos
                                ? "border-blue-500 ring-2 ring-blue-500/20"
                                : "border-[var(--border)]"
                        }`}
                    >
                        <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white">
                                    <Smartphone className="h-6 w-6" />
                                </div>
                                <div>
                                    <h2 className="text-xl font-bold text-[var(--ink)]">
                                        iPhone &amp; iPad (iOS)
                                    </h2>
                                    <p className="text-xs font-medium text-[var(--mid)]">
                                        Direct install from Safari · No App Store needed
                                    </p>
                                </div>
                            </div>
                            {isIos ? (
                                <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-700">
                                    Your Device
                                </span>
                            ) : null}
                        </div>

                        <ol className="mt-6 grid gap-4">
                            <li className="flex items-start gap-3.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">
                                    1
                                </span>
                                <div>
                                    <p className="font-semibold text-[var(--ink)]">
                                        Open <span className="text-blue-600">orva.digital/download</span> in Safari
                                    </p>
                                    <p className="mt-1 text-sm text-[var(--mid)]">
                                        If you tapped this link inside WhatsApp or Instagram, tap the Compass icon to open in Safari first.
                                    </p>
                                </div>
                            </li>

                            <li className="flex items-start gap-3.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">
                                    2
                                </span>
                                <div>
                                    <p className="flex items-center gap-1.5 font-semibold text-[var(--ink)]">
                                        Tap the Share button
                                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-blue-100 text-blue-700">
                                            <Share className="h-3.5 w-3.5" />
                                        </span>
                                    </p>
                                    <p className="mt-1 text-sm text-[var(--mid)]">
                                        Find the square-with-up-arrow icon at the bottom center of Safari (or top right on iPad).
                                    </p>
                                </div>
                            </li>

                            <li className="flex items-start gap-3.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">
                                    3
                                </span>
                                <div>
                                    <p className="flex items-center gap-1.5 font-semibold text-[var(--ink)]">
                                        Tap “Add to Home Screen”
                                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-blue-100 text-blue-700">
                                            <PlusSquare className="h-3.5 w-3.5" />
                                        </span>
                                        then tap “Add”
                                    </p>
                                    <p className="mt-1 text-sm text-[var(--mid)]">
                                        The ORVA app icon appears right on your Home Screen and launches full-screen like a native iOS app.
                                    </p>
                                </div>
                            </li>
                        </ol>
                    </div>

                    {/* Android Card */}
                    <div
                        id="android-guide"
                        className={`flex flex-col justify-between rounded-3xl border bg-[var(--white)] p-6 shadow-[var(--shadow-soft)] sm:p-7 ${
                            isAndroid
                                ? "border-emerald-500 ring-2 ring-emerald-500/20"
                                : "border-[var(--border)]"
                        }`}
                    >
                        <div>
                            <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-3">
                                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-600 text-white">
                                        <Download className="h-6 w-6" />
                                    </div>
                                    <div>
                                        <h2 className="text-xl font-bold text-[var(--ink)]">
                                            Android Phones
                                        </h2>
                                        <p className="text-xs font-medium text-[var(--mid)]">
                                            1-Tap Install · Google Play Store Ready
                                        </p>
                                    </div>
                                </div>
                                {isAndroid ? (
                                    <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700">
                                        Your Device
                                    </span>
                                ) : null}
                            </div>

                            <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
                                <p className="text-sm font-bold text-emerald-950">
                                    Fastest: 1-Tap Direct Install
                                </p>
                                <p className="mt-1 text-sm text-emerald-900/85">
                                    Install ORVA straight to your Android Home Screen &amp; App Drawer right now.
                                </p>
                                <button
                                    type="button"
                                    onClick={handleInstantInstall}
                                    disabled={installed}
                                    className="mt-3.5 inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white shadow-md shadow-emerald-600/25 transition hover:bg-emerald-700 disabled:cursor-default disabled:opacity-60"
                                >
                                    {installed ? (
                                        <>
                                            <CheckCircle2 className="h-4 w-4" />
                                            ORVA App Installed
                                        </>
                                    ) : (
                                        <>
                                            <Download className="h-4 w-4" />
                                            Install ORVA on Android
                                        </>
                                    )}
                                </button>

                                {showAndroidManualTip && !installed ? (
                                    <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-300 bg-white p-3 text-xs leading-5 text-slate-700">
                                        <MoreVertical className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                                        <span>
                                            Open this page in <strong>Google Chrome</strong>, tap the <strong>⋮ menu</strong> at top-right, and choose <strong>“Install app”</strong> or <strong>“Add to Home screen”</strong>.
                                        </span>
                                    </div>
                                ) : null}
                            </div>

                            <ol className="mt-4 grid gap-3">
                                <li className="flex items-start gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
                                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
                                        1
                                    </span>
                                    <p className="text-sm text-[var(--mid)]">
                                        Tap <strong className="text-[var(--ink)]">Install ORVA on Android</strong> above (or Chrome menu <strong className="text-[var(--ink)]">⋮ → Install app</strong>).
                                    </p>
                                </li>
                                <li className="flex items-start gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
                                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
                                        2
                                    </span>
                                    <p className="text-sm text-[var(--mid)]">
                                        Confirm <strong className="text-[var(--ink)]">Install</strong> — ORVA appears in your App Drawer and Home Screen in 3 seconds.
                                    </p>
                                </li>
                            </ol>
                        </div>

                        <div className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-bold uppercase tracking-wider text-[var(--mid)]">
                                    Works on All Android Brands
                                </span>
                                <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-bold text-blue-700">
                                    Android 7.0 – 16 · digital.orva.app
                                </span>
                            </div>
                            <p className="mt-1.5 text-xs leading-5 text-[var(--mid)]">
                                Compatible with <strong>OnePlus, Oppo, Vivo, Redmi, Realme, Poco, Motorola &amp; Samsung</strong>. On Oppo, Vivo, or Redmi phones, make sure you open this link in <strong>Google Chrome</strong> (not the built-in Oppo/Vivo/Mi Browser) and tap <strong>Allow</strong> if asked for Home Screen shortcut permission.
                            </p>
                        </div>
                    </div>
                </div>
            </section>

            {/* Mobile Features Strip */}
            <section className="mx-auto mt-12 max-w-5xl px-4 sm:px-6">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {mobileBenefits.map((item) => {
                        const Icon = item.icon;
                        return (
                            <div
                                key={item.title}
                                className="rounded-2xl border border-[var(--border)] bg-[var(--white)] p-5 shadow-[var(--shadow-soft)]"
                            >
                                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-light)] text-[var(--accent)]">
                                    <Icon className="h-5 w-5" />
                                </div>
                                <h3 className="mt-3.5 text-sm font-bold text-[var(--ink)]">
                                    {item.title}
                                </h3>
                                <p className="mt-1.5 text-xs leading-5 text-[var(--mid)]">
                                    {item.detail}
                                </p>
                            </div>
                        );
                    })}
                </div>
            </section>

            {/* Immediate Visible Install Guide Modal (so clicking Install NEVER looks like nothing happened!) */}
            {showInstallModal && !installed ? (
                <div
                    className="fixed inset-0 z-[95] flex items-end justify-center bg-slate-950/70 p-3 backdrop-blur-sm sm:items-center sm:p-4"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="android-install-modal-title"
                >
                    <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-5 text-slate-900 shadow-2xl sm:p-6">
                        <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white">
                                    <Download className="h-5 w-5" />
                                </div>
                                <div>
                                    <h3 id="android-install-modal-title" className="text-base font-extrabold text-slate-900 sm:text-lg">
                                        Install ORVA on Your Phone
                                    </h3>
                                    <p className="text-xs font-medium text-slate-500">
                                        Takes 5 seconds · Zero Play Store wait
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowInstallModal(false)}
                                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
                                aria-label="Close install guide"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        {isAndroid && (env.isInAppBrowser || env.isOemAndroidBrowser) ? (
                            <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-5 text-amber-950">
                                <p className="font-bold">
                                    {env.isOemAndroidBrowser
                                        ? `You’re using ${env.browserLabel}`
                                        : "You’re inside WhatsApp / Instagram browser"}
                                </p>
                                <p className="mt-1">Tap below to switch to Google Chrome, then tap <strong>Install</strong>:</p>
                                <button
                                    type="button"
                                    onClick={openInAndroidChrome}
                                    className="mt-2.5 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700"
                                >
                                    <ExternalLink className="h-4 w-4" />
                                    Open in Google Chrome Now
                                </button>
                            </div>
                        ) : null}

                        <ol className="mt-4 space-y-2.5 text-sm text-slate-700">
                            <li className="flex items-start gap-2.5 rounded-2xl bg-slate-50 p-3">
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">1</span>
                                <span>
                                    Open <strong>orva.digital/download</strong> in <strong>Google Chrome</strong> (not Oppo, Vivo, or Mi Browser).
                                </span>
                            </li>
                            <li className="flex items-start gap-2.5 rounded-2xl bg-slate-50 p-3">
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">2</span>
                                <span>
                                    Tap the <strong>⋮ three dots</strong> at top-right of Chrome → tap <strong>“Install app”</strong> or <strong>“Add to Home screen”</strong>.
                                </span>
                            </li>
                            <li className="flex items-start gap-2.5 rounded-2xl bg-slate-50 p-3">
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">3</span>
                                <span>
                                    Tap <strong>Install</strong> (on Oppo / Vivo / Redmi, if a permission popup asks <em>“Allow Chrome to add Home screen shortcuts”</em>, tap <strong>Allow</strong>).
                                </span>
                            </li>
                        </ol>

                        <div className="mt-4 grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={copyDownloadLink}
                                className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-800 hover:bg-slate-100"
                            >
                                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                                {copied ? "Copied!" : "Copy Link"}
                            </button>
                            <Link
                                href="/dashboard"
                                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 text-xs font-extrabold text-white hover:bg-blue-700"
                            >
                                Open Web App
                                <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                        </div>
                    </div>
                </div>
            ) : null}
        </main>
    );
}
