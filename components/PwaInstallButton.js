"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Compass, Download, MoreVertical, Share2, Smartphone } from "lucide-react";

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

function isAndroidDevice() {
    return /android/i.test(window.navigator.userAgent || "");
}

export function PwaInstallButton({ className = "" }) {
    const [installEvent, setInstallEvent] = useState(null);
    const [installed, setInstalled] = useState(false);
    const [showHelp, setShowHelp] = useState(false);
    const [platform, setPlatform] = useState("desktop");

    useEffect(() => {
        if (typeof window === "undefined") return undefined;

        queueMicrotask(() => {
            setInstalled(isStandaloneDisplay());
            if (isIosInAppBrowser()) {
                setPlatform("ios-inapp");
            } else if (isIosDevice()) {
                setPlatform("ios");
            } else if (isAndroidDevice()) {
                setPlatform("android");
            } else {
                setPlatform("desktop");
            }
        });

        async function checkRelatedApps() {
            if (!navigator.getInstalledRelatedApps) return;
            const apps = await navigator.getInstalledRelatedApps().catch(() => []);
            if (apps?.length) setInstalled(true);
        }

        function handleBeforeInstallPrompt(event) {
            event.preventDefault();
            setInstallEvent(event);
            setShowHelp(false);
        }

        function handleInstalled() {
            setInstalled(true);
            setInstallEvent(null);
            setShowHelp(false);
            window.localStorage.setItem("orva-pwa-install-dismissed", "true");
        }

        checkRelatedApps();
        window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
        window.addEventListener("appinstalled", handleInstalled);

        return () => {
            window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
            window.removeEventListener("appinstalled", handleInstalled);
        };
    }, []);

    const help = useMemo(() => {
        if (platform === "ios-inapp") {
            return {
                icon: Compass,
                text: "Tap the Compass icon to open ORVA in Safari first, then tap Share → Add to Home Screen.",
            };
        }
        if (platform === "ios") {
            return {
                icon: Share2,
                text: "On iPhone, tap Share in Safari, then choose Add to Home Screen → Add.",
            };
        }
        if (platform === "android") {
            return {
                icon: MoreVertical,
                text: "If the install popup does not open, tap the Chrome ⋮ menu and choose Install app.",
            };
        }
        return {
            icon: MoreVertical,
            text: "Open orva.digital/download on your iPhone (Safari) or Android (Chrome) to install in 1 tap.",
        };
    }, [platform]);

    async function installApp() {
        if (installed) return;
        if (!installEvent) {
            setShowHelp(true);
            return;
        }

        installEvent.prompt();
        const choice = await installEvent.userChoice.catch(() => null);
        setInstallEvent(null);
        setShowHelp(choice?.outcome !== "accepted");
    }

    const HelpIcon = help.icon;

    return (
        <div className={`grid gap-2 ${className}`}>
            <button
                type="button"
                className={installed ? "btn-liquid-glass opacity-75" : "btn-liquid-glass"}
                onClick={installApp}
                disabled={installed}
                aria-disabled={installed}
            >
                {installed ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-300" />
                ) : (
                    <Smartphone className="h-4 w-4 text-sky-300" />
                )}
                <span>{installed ? "App installed" : "Download mobile app"}</span>
                {!installed ? <Download className="h-3.5 w-3.5 opacity-80" /> : null}
            </button>

            {showHelp && !installed ? (
                <div className="max-w-sm animate-[dock-rise_240ms_cubic-bezier(0.22,1,0.36,1)_both] rounded-2xl border border-white/15 bg-white/[0.1] p-3.5 text-left text-xs font-medium leading-5 text-white/85 shadow-2xl shadow-black/25 backdrop-blur-xl">
                    <div className="flex gap-2.5">
                        <HelpIcon className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
                        <div className="grid gap-1.5">
                            <span>{help.text}</span>
                            <Link
                                href="/download"
                                className="font-bold text-sky-300 underline underline-offset-2 hover:text-sky-200"
                            >
                                Open step-by-step install guide →
                            </Link>
                        </div>
                    </div>
                </div>
            ) : null}
        </div>
    );
}
