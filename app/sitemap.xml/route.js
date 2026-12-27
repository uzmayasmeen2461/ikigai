import { NextResponse } from "next/server";
import { createSupabaseServiceRole, hasSupabaseServiceRoleKey } from "../lib/supabaseServer";
import { listPublicStorefronts, SITE_BASE_URL } from "../lib/googleStorefront";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

function escapeXml(value = "") {
    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

function toIsoDate(val) {
    try {
        return new Date(val || Date.now()).toISOString();
    } catch {
        return new Date().toISOString();
    }
}

export async function GET() {
    const now = new Date().toISOString();
    const urls = [
        { loc: `${SITE_BASE_URL}/`, lastmod: now, changefreq: "daily", priority: "1.0" },
        { loc: `${SITE_BASE_URL}/pricing`, lastmod: now, changefreq: "weekly", priority: "0.9" },
        { loc: `${SITE_BASE_URL}/services`, lastmod: now, changefreq: "weekly", priority: "0.85" },
        { loc: `${SITE_BASE_URL}/download`, lastmod: now, changefreq: "weekly", priority: "0.8" },
        { loc: `${SITE_BASE_URL}/contact`, lastmod: now, changefreq: "monthly", priority: "0.7" },
    ];

    if (hasSupabaseServiceRoleKey()) {
        try {
            const [storefronts, productsRes] = await Promise.all([
                listPublicStorefronts(),
                createSupabaseServiceRole()
                    .from("products")
                    .select("id, updated_at, created_at")
                    .order("created_at", { ascending: false })
                    .limit(1000),
            ]);

            for (const store of storefronts || []) {
                urls.push({
                    loc: `${SITE_BASE_URL}/shop/${store.slug}`,
                    lastmod: toIsoDate(store.lastModified),
                    changefreq: "daily",
                    priority: "0.85",
                });
            }

            for (const prod of productsRes?.data || []) {
                if (!prod?.id) continue;
                urls.push({
                    loc: `${SITE_BASE_URL}/catalog-item/${prod.id}`,
                    lastmod: toIsoDate(prod.updated_at || prod.created_at),
                    changefreq: "weekly",
                    priority: "0.7",
                });
            }
        } catch {
            // Gracefully serve core marketing URLs if Supabase is temporarily unavailable
        }
    }

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
        urls
            .map(
                (u) =>
                    `  <url>\n` +
                    `    <loc>${escapeXml(u.loc)}</loc>\n` +
                    `    <lastmod>${escapeXml(u.lastmod)}</lastmod>\n` +
                    `    <changefreq>${u.changefreq}</changefreq>\n` +
                    `    <priority>${u.priority}</priority>\n` +
                    `  </url>`
            )
            .join("\n") +
        `\n</urlset>\n`;

    return new NextResponse(xml, {
        status: 200,
        headers: {
            "Content-Type": "application/xml; charset=utf-8",
            "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
        },
    });
}
