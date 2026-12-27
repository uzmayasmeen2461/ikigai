import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicStorefrontBySlug, SITE_BASE_URL } from "../../lib/googleStorefront";
import { formatINR } from "../../lib/pricing";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
    const { slug } = await params;
    const data = await getPublicStorefrontBySlug(slug);
    if (!data) {
        return {
            title: "Storefront not found | ORVA",
            robots: { index: false, follow: false },
        };
    }

    const { store, products } = data;
    const locationText = [store.area, store.city].filter(Boolean).join(", ");
    const title = `${store.shopName}${locationText ? ` — ${store.category} in ${locationText}` : ` — ${store.category}`} | ORVA`;
    const topNames = products.slice(0, 4).map((p) => p.name).filter(Boolean).join(", ");
    const description =
        `${store.tagline}${topNames ? ` Featured: ${topNames}.` : ""}${locationText ? ` Located in ${locationText}.` : ""}`.slice(0, 160);
    const ogImage = products.find((p) => p.imageUrl)?.imageUrl || `${SITE_BASE_URL}/icons/orva-meta-app-icon-1024.png`;

    return {
        title,
        description,
        alternates: { canonical: store.url },
        robots: { index: true, follow: true },
        openGraph: {
            title,
            description,
            url: store.url,
            type: "website",
            siteName: "ORVA",
            images: [{ url: ogImage, alt: store.shopName }],
        },
        twitter: {
            card: "summary_large_image",
            title,
            description,
            images: [ogImage],
        },
    };
}

export default async function PublicStorefrontPage({ params }) {
    const { slug } = await params;
    const data = await getPublicStorefrontBySlug(slug);
    if (!data) notFound();

    const { store, products } = data;
    const locationText = [store.area, store.city].filter(Boolean).join(", ");
    const waBase = store.whatsappDigits ? `https://wa.me/${store.whatsappDigits}` : "";

    // Rich LocalBusiness + ItemList JSON-LD for 100% free Google organic & local indexing
    const jsonLd = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "Store",
                "@id": `${store.url}#store`,
                name: store.shopName,
                description: store.tagline,
                url: store.url,
                image: products.find((p) => p.imageUrl)?.imageUrl || `${SITE_BASE_URL}/icons/orva-meta-app-icon-1024.png`,
                telephone: store.phone || store.whatsapp || undefined,
                address: {
                    "@type": "PostalAddress",
                    streetAddress: store.address || store.area || undefined,
                    addressLocality: store.city || "India",
                    addressCountry: "IN",
                },
                areaServed: locationText || "India",
                hasMap: store.googleMapsUrl || undefined,
            },
            {
                "@type": "ItemList",
                name: `${store.shopName} Catalog`,
                numberOfItems: products.length,
                itemListElement: products.slice(0, 50).map((item, idx) => ({
                    "@type": "ListItem",
                    position: idx + 1,
                    item: {
                        "@type": "Product",
                        name: item.name,
                        description: item.description || `${item.name} available at ${store.shopName}`,
                        image: item.imageUrl || undefined,
                        sku: item.sku || String(item.id),
                        url: item.url,
                        offers: item.price > 0
                            ? {
                                "@type": "Offer",
                                priceCurrency: "INR",
                                price: item.price,
                                availability: item.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
                                url: item.url,
                            }
                            : undefined,
                    },
                })),
            },
        ],
    };

    return (
        <div className="min-h-screen bg-[#f6f8fc] text-slate-900">
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
            />

            {/* Hero Storefront Header */}
            <header className="border-b border-slate-200/80 bg-gradient-to-br from-[#0b1530] via-[#132656] to-[#1b4fd8] text-white">
                <div className="mx-auto max-w-6xl px-5 py-10 sm:py-14">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div>
                            <span className="inline-flex items-center gap-2 rounded-full border border-sky-300/30 bg-white/10 px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-sky-200">
                                {store.category}
                                {locationText ? ` · ${locationText}` : ""}
                            </span>
                            <h1 className="mt-4 text-3xl font-black tracking-tight sm:text-5xl">
                                {store.shopName}
                            </h1>
                            <p className="mt-3 max-w-2xl text-base leading-7 text-slate-200 sm:text-lg">
                                {store.tagline}
                            </p>
                            {store.address ? (
                                <p className="mt-2 text-sm text-sky-200/90">📍 {store.address}</p>
                            ) : null}
                            {store.contactName || store.phone ? (
                                <p className="mt-1.5 text-sm text-slate-200/90">
                                    {store.contactName ? `Contact: ${store.contactName}` : ""}
                                    {store.contactName && store.phone ? " · " : ""}
                                    {store.phone ? `📞 ${store.phone}` : ""}
                                </p>
                            ) : null}
                        </div>

                        <div className="flex flex-wrap gap-3">
                            {waBase ? (
                                <a
                                    href={`${waBase}?text=${encodeURIComponent(`Hi ${store.shopName}, I found your shop on Google / ORVA and would like to know more!`)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-2 rounded-full bg-emerald-500 px-6 py-3 text-sm font-extrabold text-white shadow-lg shadow-emerald-950/30 transition hover:bg-emerald-400"
                                >
                                    💬 WhatsApp Shop
                                </a>
                            ) : null}
                            {store.phoneDigits ? (
                                <a
                                    href={`tel:+${store.phoneDigits}`}
                                    className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 py-3 text-sm font-bold text-white backdrop-blur transition hover:bg-white/20"
                                >
                                    📞 Call Shop
                                </a>
                            ) : null}
                            {store.googleMapsUrl ? (
                                <a
                                    href={store.googleMapsUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 py-3 text-sm font-bold text-white backdrop-blur transition hover:bg-white/20"
                                >
                                    🗺️ Google Maps
                                </a>
                            ) : null}
                        </div>
                    </div>
                </div>
            </header>

            {/* Product & Service Catalog */}
            <main className="mx-auto max-w-6xl px-5 py-10">
                <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h2 className="text-xl font-black text-slate-900 sm:text-2xl">
                            Products &amp; Services ({products.length})
                        </h2>
                        <p className="mt-1 text-sm text-slate-600">
                            Verified live catalog · Updated directly by {store.shopName}
                        </p>
                    </div>
                </div>

                {products.length === 0 ? (
                    <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center shadow-sm">
                        <p className="text-lg font-bold text-slate-800">Catalog coming soon</p>
                        <p className="mt-2 text-sm text-slate-500">
                            {store.shopName} is setting up their live products on ORVA. Contact them directly for latest availability.
                        </p>
                    </div>
                ) : (
                    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                        {products.map((item) => {
                            const orderWaUrl = waBase
                                ? `${waBase}?text=${encodeURIComponent(`Hi ${store.shopName}, I saw "${item.name}" (${item.price > 0 ? formatINR(item.price) : "price inquiry"}) on your ORVA Google catalog. Is it available?`)}`
                                : "";
                            return (
                                <article
                                    key={item.id}
                                    className="flex flex-col overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg"
                                >
                                    <Link href={`/catalog-item/${item.id}`} className="block aspect-[4/3] w-full overflow-hidden bg-slate-100">
                                        {item.imageUrl ? (
                                            /* eslint-disable-next-line @next/next/no-img-element */
                                            <img
                                                src={item.imageUrl}
                                                alt={`${item.name} — ${store.shopName}`}
                                                loading="lazy"
                                                className="h-full w-full object-cover transition duration-300 hover:scale-105"
                                            />
                                        ) : (
                                            <div className="flex h-full w-full items-center justify-center text-sm font-semibold text-slate-400">
                                                No image
                                            </div>
                                        )}
                                    </Link>

                                    <div className="flex flex-1 flex-col p-5">
                                        <div className="flex items-start justify-between gap-2">
                                            <Link href={`/catalog-item/${item.id}`} className="text-lg font-extrabold text-slate-900 hover:text-blue-700">
                                                {item.name}
                                            </Link>
                                            {item.price > 0 ? (
                                                <span className="shrink-0 rounded-full bg-blue-50 px-3 py-1 text-sm font-black text-blue-700">
                                                    {formatINR(item.price)}
                                                </span>
                                            ) : null}
                                        </div>

                                        {item.description ? (
                                            <p className="mt-2 line-clamp-2 text-sm leading-6 text-slate-600">
                                                {item.description}
                                            </p>
                                        ) : null}

                                        <div className="mt-auto flex items-center gap-2 pt-5">
                                            {orderWaUrl ? (
                                                <a
                                                    href={orderWaUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="flex-1 rounded-2xl bg-emerald-600 px-4 py-2.5 text-center text-sm font-bold text-white transition hover:bg-emerald-500"
                                                >
                                                    Order on WhatsApp
                                                </a>
                                            ) : (
                                                <Link
                                                    href={`/catalog-item/${item.id}`}
                                                    className="flex-1 rounded-2xl bg-blue-600 px-4 py-2.5 text-center text-sm font-bold text-white transition hover:bg-blue-500"
                                                >
                                                    View Details
                                                </Link>
                                            )}
                                        </div>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}
            </main>

            {/* Subtle ORVA Powered-By Footer */}
            <footer className="mt-12 border-t border-slate-200 bg-white py-8">
                <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 text-sm text-slate-500">
                    <p>
                        © {new Date().getFullYear()} <strong className="text-slate-800">{store.shopName}</strong>
                        {locationText ? ` · ${locationText}` : ""}
                    </p>
                    <Link
                        href="/"
                        className="inline-flex items-center gap-2 font-semibold text-blue-700 hover:underline"
                    >
                        Powered by ORVA — Get your shop on Google &amp; Instagram →
                    </Link>
                </div>
            </footer>
        </div>
    );
}
