"use client";

import { useEffect, useRef } from "react";

const reactiveSelector = [
    ".interactive-tile",
    ".orva-specular-card",
    ".orva-liquid-surface",
    ".ui-card",
    ".dashboard-card",
    ".dashboard-panel",
    ".premium-panel",
    ".btn",
    ".btn-primary",
    ".btn-secondary",
    ".btn-ghost",
    ".btn-dark",
    ".btn-liquid",
    ".btn-liquid-glass",
    ".orva-liquid-pill-btn",
    ".liquid-fab",
].join(",");

function canRunMotion() {
    if (typeof window === "undefined") return false;
    return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function OrvaInteractionEffects() {
    const glowRef = useRef(null);
    const frameRef = useRef(null);
    const lastPointerRef = useRef({ x: 0, y: 0 });

    useEffect(() => {
        if (!canRunMotion()) return undefined;

        const root = document.documentElement;
        const glow = glowRef.current;

        const updatePointer = () => {
            frameRef.current = null;
            const { x, y } = lastPointerRef.current;
            root.style.setProperty("--orva-pointer-x", `${x}px`);
            root.style.setProperty("--orva-pointer-y", `${y}px`);

            if (glow) {
                glow.style.transform = `translate3d(${x - 130}px, ${y - 130}px, 0)`;
            }
        };

        const handlePointerMove = (event) => {
            lastPointerRef.current = { x: event.clientX, y: event.clientY };
            if (!frameRef.current) frameRef.current = window.requestAnimationFrame(updatePointer);

            const target = event.target.closest?.(reactiveSelector);
            if (!target) return;

            const rect = target.getBoundingClientRect();
            target.style.setProperty("--orva-card-x", `${event.clientX - rect.left}px`);
            target.style.setProperty("--orva-card-y", `${event.clientY - rect.top}px`);
        };

        window.addEventListener("pointermove", handlePointerMove, { passive: true });

        return () => {
            window.removeEventListener("pointermove", handlePointerMove);
            if (frameRef.current) window.cancelAnimationFrame(frameRef.current);
        };
    }, []);

    return <div ref={glowRef} className="orva-cursor-glow" aria-hidden="true" />;
}
