import { formatInventoryStatus, productName, productNotes } from "./inventory";
import { formatINR } from "./pricing";

export function buildProductCatalogUrl(product) {
    const origin =
        typeof window !== "undefined" && window.location?.origin
            ? window.location.origin
            : "https://www.orva.digital";
    if (!product?.id) return `${origin}/`;
    return `${origin}/catalog-item/${product.id}`;
}

export function buildDirectShareMessage(product, { includeUrl = true } = {}) {
    const name = productName(product) || product?.name || "Featured Product";
    const price = Number(product?.price ?? product?.selling_price ?? 0);
    const status = product?.status ? formatInventoryStatus(product.status) : "";
    const notes = productNotes(product) || String(product?.description || "").trim();
    const url = buildProductCatalogUrl(product);

    const lines = [
        `*${name}*`,
        price > 0 ? `Price: ${formatINR(price)}` : "",
        status ? `Status: ${status}` : "",
        notes ? notes.slice(0, 160) : "",
        includeUrl ? `\nView & Order: ${url}` : "",
    ].filter(Boolean);

    return lines.join("\n");
}

export function openWhatsAppShare(product) {
    const text = buildDirectShareMessage(product, { includeUrl: true });
    const shareUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(shareUrl, "_blank", "noopener,noreferrer");
}

export function openTelegramShare(product) {
    const url = buildProductCatalogUrl(product);
    const text = buildDirectShareMessage(product, { includeUrl: false });
    const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
    window.open(shareUrl, "_blank", "noopener,noreferrer");
}
