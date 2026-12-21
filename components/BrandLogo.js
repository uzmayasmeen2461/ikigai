import Image from "next/image";
import { BRAND } from "../config/branding";

export function BrandLogo({ size = "default", showTagline = false, tone = "dark", className = "" }) {
    const compact = size === "compact";
    const markSize = compact ? 34 : 42;
    const isLight = tone === "light";

    return (
        <div className={`inline-flex items-center gap-3 ${className}`}>
            <Image
                src="/orva-logo-mark-alpha.svg"
                alt=""
                width={markSize}
                height={markSize}
                className={[
                    "shrink-0 rounded-lg object-cover shadow-sm shadow-blue-500/20 ring-1 transition duration-150 group-hover:-translate-y-px",
                    isLight ? "ring-slate-900/10" : "ring-white/10",
                    compact ? "h-[34px] w-[34px]" : "h-[42px] w-[42px]",
                ].join(" ")}
                aria-hidden="true"
                priority={compact}
            />
            <span className="leading-none">
                <span
                    className={[
                        "block font-display font-bold",
                        isLight ? "text-slate-950" : "text-white",
                        compact ? "text-lg tracking-[0.02em]" : "text-xl tracking-[0.01em]",
                    ].join(" ")}
                >
                    {BRAND.name}
                </span>
                {showTagline ? (
                    <span
                        className={[
                            "mt-1 block text-xs font-semibold uppercase tracking-[0.16em]",
                            isLight ? "text-slate-500" : "text-white/30",
                        ].join(" ")}
                    >
                        {BRAND.tagline}
                    </span>
                ) : null}
            </span>
        </div>
    );
}
