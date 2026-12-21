"use client";

import { useEffect, useRef } from "react";

/**
 * Lightweight 60fps HTML5 Canvas + CSS Crystalline Glacier & Moving Starfield Backdrop.
 * - variant="light": luminous sapphire/ice twinkling stars + translucent drifting crystal glacier shards
 * - variant="dark": deep starry cosmos with twinkling stars, occasional shooting stars & glowing cyan/sapphire ice glaciers
 */
export function OrvaCosmicGlacierBackdrop({ variant = "light", className = "" }) {
    const canvasRef = useRef(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || typeof window === "undefined") return undefined;

        const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
        const ctx = canvas.getContext("2d");
        if (!ctx) return undefined;

        let rafId = 0;
        let width = 0;
        let height = 0;
        let dpr = Math.min(window.devicePixelRatio || 1, 2);
        const pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };

        const isDark = variant === "dark";

        const starCount = isDark ? 85 : 58;
        const shardCount = isDark ? 11 : 12;

        const stars = [];
        const shards = [];
        const shootingStars = [];

        const resize = () => {
            const parent = canvas.parentElement;
            width = parent ? parent.clientWidth : window.innerWidth;
            height = parent ? parent.clientHeight : 640;
            dpr = Math.min(window.devicePixelRatio || 1, 2);
            canvas.width = Math.max(1, Math.floor(width * dpr));
            canvas.height = Math.max(1, Math.floor(height * dpr));
            canvas.style.width = `${width}px`;
            canvas.style.height = `${height}px`;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        };

        const seedParticles = () => {
            stars.length = 0;
            for (let i = 0; i < starCount; i += 1) {
                const isSparkle = i % 5 === 0;
                stars.push({
                    x: Math.random() * width,
                    y: Math.random() * height,
                    r: isSparkle ? 1.8 + Math.random() * 1.9 : 0.8 + Math.random() * 1.5,
                    vx: (Math.random() - 0.5) * 0.24 + (isDark ? 0.14 : 0.18),
                    vy: -0.08 - Math.random() * 0.22,
                    phase: Math.random() * Math.PI * 2,
                    twinkleSpeed: 0.015 + Math.random() * 0.025,
                    sparkle: isSparkle,
                    depth: 0.35 + Math.random() * 0.65,
                    hue: i % 3 === 0 ? "cyan" : i % 3 === 1 ? "blue" : "white",
                });
            }

            shards.length = 0;
            for (let i = 0; i < shardCount; i += 1) {
                const size = 28 + Math.random() * 58;
                const sides = 4 + (i % 3); // 4-6 faceted ice crystal polygons
                const vertices = [];
                for (let s = 0; s < sides; s += 1) {
                    const angle = (Math.PI * 2 * s) / sides;
                    const jitter = 0.68 + ((s * 37 + i * 19) % 32) / 100;
                    vertices.push({
                        x: Math.cos(angle) * size * jitter,
                        y: Math.sin(angle) * size * (jitter * (s % 2 === 0 ? 1.15 : 0.8)),
                    });
                }
                shards.push({
                    x: Math.random() * width,
                    y: Math.random() * height,
                    vx: (Math.random() > 0.5 ? 1 : -1) * (0.14 + Math.random() * 0.22),
                    vy: -0.06 - Math.random() * 0.14,
                    rot: Math.random() * Math.PI * 2,
                    vrot: (Math.random() - 0.5) * 0.0032,
                    alpha: isDark ? 0.09 + Math.random() * 0.11 : 0.14 + Math.random() * 0.14,
                    depth: 0.4 + Math.random() * 0.6,
                    vertices,
                    tint: i % 2 === 0 ? "ice" : "sapphire",
                });
            }
        };

        const spawnShootingStar = () => {
            if (!isDark && Math.random() > 0.45) return;
            shootingStars.push({
                x: Math.random() * width * 0.75,
                y: Math.random() * height * 0.45,
                vx: 5.2 + Math.random() * 4.5,
                vy: 1.8 + Math.random() * 2.2,
                len: 65 + Math.random() * 75,
                life: 1,
            });
        };

        const drawFourPointStar = (x, y, radius, fill) => {
            ctx.save();
            ctx.translate(x, y);
            ctx.beginPath();
            const inner = radius * 0.32;
            for (let i = 0; i < 8; i += 1) {
                const r = i % 2 === 0 ? radius * 2.1 : inner;
                const angle = (Math.PI / 4) * i;
                const px = Math.cos(angle) * r;
                const py = Math.sin(angle) * r;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fillStyle = fill;
            ctx.fill();
            ctx.restore();
        };

        const drawShard = (shard, pxOffset, pyOffset) => {
            ctx.save();
            ctx.translate(shard.x + pxOffset, shard.y + pyOffset);
            ctx.rotate(shard.rot);

            const verts = shard.vertices;
            ctx.beginPath();
            verts.forEach((v, idx) => {
                if (idx === 0) ctx.moveTo(v.x, v.y);
                else ctx.lineTo(v.x, v.y);
            });
            ctx.closePath();

            const grad = ctx.createLinearGradient(-45, -45, 45, 45);
            if (isDark) {
                if (shard.tint === "ice") {
                    grad.addColorStop(0, `rgba(186, 230, 253, ${shard.alpha * 1.4})`);
                    grad.addColorStop(0.5, `rgba(56, 189, 248, ${shard.alpha * 0.85})`);
                    grad.addColorStop(1, `rgba(27, 79, 216, ${shard.alpha * 0.2})`);
                } else {
                    grad.addColorStop(0, `rgba(224, 242, 254, ${shard.alpha * 1.2})`);
                    grad.addColorStop(0.6, `rgba(99, 102, 241, ${shard.alpha * 0.65})`);
                    grad.addColorStop(1, `rgba(15, 23, 42, 0.02)`);
                }
            } else {
                if (shard.tint === "ice") {
                    grad.addColorStop(0, `rgba(255, 255, 255, ${shard.alpha * 2.6})`);
                    grad.addColorStop(0.55, `rgba(125, 211, 252, ${shard.alpha * 1.25})`);
                    grad.addColorStop(1, `rgba(59, 130, 246, ${shard.alpha * 0.35})`);
                } else {
                    grad.addColorStop(0, `rgba(224, 242, 254, ${shard.alpha * 2.2})`);
                    grad.addColorStop(0.55, `rgba(147, 197, 253, ${shard.alpha * 1.15})`);
                    grad.addColorStop(1, `rgba(99, 102, 241, ${shard.alpha * 0.25})`);
                }
            }

            ctx.fillStyle = grad;
            ctx.fill();

            // Crisp specular crystalline edge + internal facet ridge
            ctx.strokeStyle = isDark
                ? `rgba(186, 230, 253, ${shard.alpha * 1.9})`
                : `rgba(56, 189, 248, ${shard.alpha * 1.6})`;
            ctx.lineWidth = 1;
            ctx.stroke();

            if (verts.length >= 4) {
                ctx.beginPath();
                ctx.moveTo(verts[0].x, verts[0].y);
                ctx.lineTo(verts[2].x, verts[2].y);
                ctx.strokeStyle = isDark
                    ? `rgba(255, 255, 255, ${shard.alpha * 1.1})`
                    : `rgba(255, 255, 255, ${shard.alpha * 2.2})`;
                ctx.lineWidth = 0.8;
                ctx.stroke();
            }

            ctx.restore();
        };

        let frameCount = 0;

        const render = () => {
            frameCount += 1;
            ctx.clearRect(0, 0, width, height);

            // Smooth pointer easing for subtle parallax
            pointer.x += (pointer.tx - pointer.x) * 0.04;
            pointer.y += (pointer.ty - pointer.y) * 0.04;

            const shiftX = (pointer.x - 0.5) * 28;
            const shiftY = (pointer.y - 0.5) * 20;

            // 1. Drifting crystalline glacier shards
            for (const shard of shards) {
                if (!reducedMotion) {
                    shard.x += shard.vx;
                    shard.y += shard.vy;
                    shard.rot += shard.vrot;
                    if (shard.x > width + 90) shard.x = -90;
                    if (shard.x < -90) shard.x = width + 90;
                    if (shard.y < -90) shard.y = height + 90;
                    if (shard.y > height + 90) shard.y = -90;
                }
                drawShard(shard, shiftX * shard.depth, shiftY * shard.depth);
            }

            // 2. Moving twinkling stars
            for (const star of stars) {
                if (!reducedMotion) {
                    star.x += star.vx;
                    star.y += star.vy;
                    star.phase += star.twinkleSpeed;
                    if (star.x > width + 10) star.x = -10;
                    if (star.x < -10) star.x = width + 10;
                    if (star.y < -10) star.y = height + 10;
                }

                const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(star.phase));
                const sx = star.x + shiftX * star.depth * 0.7;
                const sy = star.y + shiftY * star.depth * 0.7;

                let color;
                if (isDark) {
                    color =
                        star.hue === "cyan"
                            ? `rgba(125, 211, 252, ${twinkle * 0.92})`
                            : star.hue === "blue"
                                ? `rgba(147, 197, 253, ${twinkle * 0.85})`
                                : `rgba(255, 255, 255, ${twinkle * 0.95})`;
                } else {
                    color =
                        star.hue === "cyan"
                            ? `rgba(14, 165, 233, ${twinkle * 0.65})`
                            : star.hue === "blue"
                                ? `rgba(27, 79, 216, ${twinkle * 0.55})`
                                : `rgba(99, 102, 241, ${twinkle * 0.45})`;
                }

                if (star.sparkle) {
                    drawFourPointStar(sx, sy, star.r, color);
                } else {
                    ctx.beginPath();
                    ctx.arc(sx, sy, star.r, 0, Math.PI * 2);
                    ctx.fillStyle = color;
                    ctx.fill();
                }
            }

            // 3. Occasional sleek shooting star streaks
            if (!reducedMotion && frameCount % (isDark ? 150 : 240) === 0) {
                spawnShootingStar();
            }

            for (let i = shootingStars.length - 1; i >= 0; i -= 1) {
                const s = shootingStars[i];
                s.x += s.vx;
                s.y += s.vy;
                s.life -= 0.018;

                if (s.life <= 0 || s.x > width + 120 || s.y > height + 120) {
                    shootingStars.splice(i, 1);
                    continue;
                }

                const tailX = s.x - s.vx * (s.len / 6);
                const tailY = s.y - s.vy * (s.len / 6);
                const trail = ctx.createLinearGradient(s.x, s.y, tailX, tailY);
                if (isDark) {
                    trail.addColorStop(0, `rgba(255, 255, 255, ${s.life * 0.95})`);
                    trail.addColorStop(0.35, `rgba(125, 211, 252, ${s.life * 0.7})`);
                    trail.addColorStop(1, "rgba(56, 189, 248, 0)");
                } else {
                    trail.addColorStop(0, `rgba(37, 99, 235, ${s.life * 0.75})`);
                    trail.addColorStop(0.4, `rgba(56, 189, 248, ${s.life * 0.45})`);
                    trail.addColorStop(1, "rgba(56, 189, 248, 0)");
                }

                ctx.beginPath();
                ctx.moveTo(s.x, s.y);
                ctx.lineTo(tailX, tailY);
                ctx.strokeStyle = trail;
                ctx.lineWidth = isDark ? 2 : 1.75;
                ctx.lineCap = "round";
                ctx.stroke();

                drawFourPointStar(
                    s.x,
                    s.y,
                    isDark ? 2.2 : 1.8,
                    isDark ? `rgba(255,255,255,${s.life})` : `rgba(27,79,216,${s.life * 0.85})`
                );
            }

            if (!reducedMotion) {
                rafId = window.requestAnimationFrame(render);
            }
        };

        const handlePointerMove = (e) => {
            pointer.tx = e.clientX / Math.max(1, window.innerWidth);
            pointer.ty = e.clientY / Math.max(1, window.innerHeight);
        };

        resize();
        seedParticles();
        render();

        const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => {
            resize();
            seedParticles();
        }) : null;
        if (ro && canvas.parentElement) ro.observe(canvas.parentElement);

        window.addEventListener("pointermove", handlePointerMove, { passive: true });

        return () => {
            if (rafId) window.cancelAnimationFrame(rafId);
            if (ro) ro.disconnect();
            window.removeEventListener("pointermove", handlePointerMove);
        };
    }, [variant]);

    const isDark = variant === "dark";

    return (
        <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
        >
            {/* Interactive 60fps Moving Starfield & Crystalline Glacier Shards */}
            <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

            {/* Slow-drifting bottom glacial horizon ridges */}
            <svg
                viewBox="0 0 1440 260"
                preserveAspectRatio="none"
                className={`orva-glacier-drift absolute bottom-0 left-[-6%] h-40 w-[112%] sm:h-56 ${
                    isDark ? "opacity-35" : "opacity-55"
                }`}
            >
                <defs>
                    <linearGradient id={`glacierBack-${variant}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={isDark ? "#38bdf8" : "#93c5fd"} stopOpacity={isDark ? "0.38" : "0.34"} />
                        <stop offset="100%" stopColor={isDark ? "#0b1424" : "#f7f9fc"} stopOpacity="0" />
                    </linearGradient>
                    <linearGradient id={`glacierFront-${variant}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor={isDark ? "#bae6fd" : "#ffffff"} stopOpacity={isDark ? "0.28" : "0.85"} />
                        <stop offset="55%" stopColor={isDark ? "#0ea5e9" : "#bfdbfe"} stopOpacity={isDark ? "0.18" : "0.35"} />
                        <stop offset="100%" stopColor={isDark ? "#0b1424" : "#f7f9fc"} stopOpacity="0" />
                    </linearGradient>
                </defs>
                {/* Back crystalline glacier peaks */}
                <polygon
                    points="0,260 110,130 235,195 390,82 540,178 720,64 890,170 1070,92 1230,175 1365,108 1440,165 1440,260"
                    fill={`url(#glacierBack-${variant})`}
                />
                {/* Front translucent ice ridge */}
                <polygon
                    points="0,260 170,175 310,115 470,210 650,122 820,205 995,112 1165,196 1320,138 1440,200 1440,260"
                    fill={`url(#glacierFront-${variant})`}
                />
            </svg>
        </div>
    );
}
