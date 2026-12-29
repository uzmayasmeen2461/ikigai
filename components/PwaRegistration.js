"use client";

import { useEffect } from "react";

export function PwaRegistration() {
    useEffect(() => {
        if (typeof window === "undefined") return undefined;

        // Capture Chrome's beforeinstallprompt globally on first page load so navigating to /download NEVER loses it!
        function onBeforeInstallPrompt(event) {
            event.preventDefault();
            window.__orvaDeferredPrompt = event;
            window.dispatchEvent(new CustomEvent("orva:install-ready"));
        }

        function onAppInstalled() {
            window.__orvaDeferredPrompt = null;
            window.localStorage.setItem("orva-pwa-install-dismissed", "true");
            window.dispatchEvent(new CustomEvent("orva:app-installed"));
        }

        window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
        window.addEventListener("appinstalled", onAppInstalled);

        const registerSw = () => {
            if (!("serviceWorker" in navigator)) return;
            if (process.env.NODE_ENV !== "production") return;
            navigator.serviceWorker
                .register("/sw.js", { scope: "/" })
                .then((registration) => registration.update().catch(() => {}))
                .catch(() => {});
        };

        // Register immediately if page already loaded before React hydrated!
        if (document.readyState === "complete") {
            registerSw();
        } else {
            window.addEventListener("load", registerSw, { once: true });
        }

        return () => {
            window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
            window.removeEventListener("appinstalled", onAppInstalled);
            window.removeEventListener("load", registerSw);
        };
    }, []);

    return null;
}
