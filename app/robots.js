import { SITE_BASE_URL } from "./lib/googleStorefront";

export default function robots() {
    return {
        rules: [
            {
                userAgent: "*",
                allow: ["/", "/shop/", "/catalog-item/", "/pricing", "/services", "/download", "/contact"],
                disallow: ["/dashboard/", "/admin/", "/api/", "/worker/", "/partner/", "/login", "/signup", "/payment"],
            },
        ],
        sitemap: `${SITE_BASE_URL}/sitemap.xml`,
        host: SITE_BASE_URL,
    };
}
