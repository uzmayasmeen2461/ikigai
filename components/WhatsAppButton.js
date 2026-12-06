"use client";

import { MessageCircle } from "lucide-react";

export function WhatsAppButton() {
    return (
        <div className="group fixed bottom-6 right-5 z-50 sm:bottom-8 sm:right-7">
            <a
                href="https://wa.me/919281307982"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Chat with ORVA on WhatsApp"
                className="relative flex h-14 items-center gap-2.5 rounded-full border border-white/30 bg-[linear-gradient(135deg,#16a34a_0%,#10b981_60%,#059669_100%)] px-4 text-white shadow-[0_18px_40px_-8px_rgba(16,185,129,0.58),inset_0_1.5px_0_rgba(255,255,255,0.45)] backdrop-blur-md transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:scale-[1.03] hover:shadow-[0_24px_50px_-8px_rgba(16,185,129,0.68),inset_0_1.5px_0_rgba(255,255,255,0.6)] active:scale-95"
            >
                <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-1.5 -z-10 rounded-full bg-emerald-400/35 animate-[liquid-ripple_3.2s_ease-out_infinite]"
                />
                <MessageCircle className="h-6 w-6 shrink-0 transition-transform duration-300 group-hover:rotate-6" />
                <span className="hidden pr-1 text-sm font-bold tracking-tight sm:inline">
                    Chat with us
                </span>
            </a>
        </div>
    );
}
