"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Compass, Download, Share, X } from "lucide-react";

function isStandaloneDisplay() {
    return (
        window.matchMedia?.("(display-mode: standalone)")?.matches ||
        window.navigator.standalone === true ||
        Boolean(window.Capacitor?.isNativePlatform?.())
    );
}

function isIosDevice() {
    const ua = window.navigator.userAgent || "";
    const isIpadOs =
        window.navigator.platform === "MacIntel" && (window.navigator.maxTouchPoints || 0) > 1;
    return /iphone|ipad|ipod/i.test(ua) || isIpadOs;
}

function isIosInAppBrowser() {
    const ua = window.navigator.userAgent || "";
    return isIosDevice() && /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|LinkedInApp|Line\/|Twitter|Snapchat/i.test(ua);
}

function isMobileDevice() {
    return /android|iphone|ipad|ipod/i.test(window.navigator.userAgent || "") || isIosDevice();
}

export function PwaInstallPrompt() {
    const pathname = usePathname();
    const [installEvent, setInstallEvent] = useState(null);
    const [visible, setVisible] = useState(() => false);
    const [dismissed, setDismissed] = useState(false);
    const [ios, setIos] = useState(false);
    const [iosInApp, setIosInApp] = useState(false);

    useEffect(() => {
        if (typeof window === "undefined") return undefined;
        if (isStandaloneDisplay()) return undefined;
        if (window.localStorage.getItem("orva-pwa-install-dismissed") === "true") return undefined;

        const detectedIos = isIosDevice();
        const detectedIosInApp = isIosInAppBrowser();
        setIos(detectedIos);
        setIosInApp(detectedIosInApp);

        const mobile = isMobileDevice();

        if (window.__orvaDeferredPrompt) {
            setInstallEvent(window.__orvaDeferredPrompt);
            setVisible(true);
        }

        function handleBeforeInstallPrompt(event) {
            event.preventDefault();
            window.__orvaDeferredPrompt = event;
            setInstallEvent(event);
            setVisible(true);
        }

        function handleGlobalReady() {
            if (window.__orvaDeferredPrompt) {
                setInstallEvent(window.__orvaDeferredPrompt);
                setVisible(true);
            }
        }

        function handleInstalled() {
            window.__orvaDeferredPrompt = null;
            setInstallEvent(null);
            setVisible(false);
            window.localStorage.setItem("orva-pwa-install-dismissed", "true");
        }

        window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
        window.addEventListener("orva:install-ready", handleGlobalReady);
        window.addEventListener("appinstalled", handleInstalled);
        window.addEventListener("orva:app-installed", handleInstalled);

        const fallbackTimer = window.setTimeout(() => {
            if (mobile && (detectedIos || !window.__orvaDeferredPrompt)) setVisible(true);
        }, 2000);

        return () => {
            window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
            window.removeEventListener("orva:install-ready", handleGlobalReady);
            window.removeEventListener("appinstalled", handleInstalled);
            window.removeEventListener("orva:app-installed", handleInstalled);
            window.clearTimeout(fallbackTimer);
        };
    }, []);

    const canInstall = Boolean(installEvent);
    const helperText = useMemo(() => {
        if (iosInApp) return "Open in Safari first, then tap Share → Add to Home Screen.";
        if (ios) return "Tap Share in Safari, then choose Add to Home Screen.";
        if (canInstall) return "Install ORVA on your phone for instant full-screen access.";
        return "Open the browser menu and choose Install app or Add to Home screen.";
    }, [canInstall, ios, iosInApp]);

    if (!visible || dismissed || pathname === "/download") return null;

    async function installApp() {
        if (!installEvent) return;
        installEvent.prompt();
        await installEvent.userChoice.catch(() => null);
        setInstallEvent(null);
        setVisible(false);
    }

    function dismiss() {
        setDismissed(true);
        window.localStorage.setItem("orva-pwa-install-dismissed", "true");
    }

    return (
        <div className="liquid-dock safe-bottom fixed inset-x-3 bottom-4 z-[80] mx-auto max-w-md animate-[dock-rise_320ms_cubic-bezier(0.22,1,0.36,1)_both] rounded-3xl p-4 sm:bottom-6">
            <div className="flex items-start gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,#1b4fd8,#3b72f6)] text-white shadow-lg shadow-blue-600/30">
                    {iosInApp ? (
                        <Compass className="h-5 w-5" />
                    ) : ios ? (
                        <Share className="h-5 w-5" />
                    ) : (
                        <Download className="h-5 w-5" />
                    )}
                </div>
                <div className="min-w-0 flex-1">
                    <p className="font-bold text-[var(--ink)]">Install ORVA mobile app</p>
                    <p className="mt-1 text-sm leading-5 text-[var(--mid)]">{helperText}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                        {canInstall ? (
                            <button
                                type="button"
                                className="btn-liquid min-h-10 px-4 py-2 text-xs"
                                onClick={installApp}
                            >
                                <Download className="h-3.5 w-3.5" />
                                Install now
                            </button>
                        ) : null}
                        {ios ? (
                            <Link
                                href="/download"
                                onClick={dismiss}
                                className="inline-flex min-h-9 items-center rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-bold text-[var(--accent)] transition hover:bg-[var(--accent-light)]"
                            >
                                iPhone Install Guide →
                            </Link>
                        ) : !canInstall ? (
                            <Link
                                href="/download"
                                onClick={dismiss}
                                className="inline-flex min-h-9 items-center rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-bold text-[var(--accent)] transition hover:bg-[var(--accent-light)]"
                            >
                                Install Guide →
                            </Link>
                        ) : null}
                    </div>
                </div>
                <button
                    type="button"
                    className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--muted)] transition hover:bg-[var(--surface)] hover:text-[var(--ink)]"
                    onClick={dismiss}
                    aria-label="Dismiss install prompt"
                >
                    <X className="h-4 w-4" />
                </button>
            </div>
        </div>
    );
}
