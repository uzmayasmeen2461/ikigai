import { NextResponse } from "next/server";
import { createSupabaseServiceRole, getAuthenticatedUser, hasSupabaseServiceRoleKey } from "../../../lib/supabaseServer";
import { getPromptStudioUsage } from "../../../lib/promptStudioCredits";

function buildPersonalizedChips({ shopName = "", category = "", sampleProducts = [] }) {
    const cat = `${category} ${shopName} ${sampleProducts.join(" ")}`.toLowerCase();

    if (/boutique|saree|kurti|lehenga|fashion|cloth|garment|dress|libas|apparel|tailor/.test(cat)) {
        return [
            { label: "New Collection Reel", prompt: `Create a marketing video & poster for ${shopName || "my boutique"} showcasing our new festive & daily wear collection` },
            { label: "Weekend Sale Offer", prompt: `Weekend special discount offer for ${shopName || "my boutique"} — stylish ethnic wear & custom stitching` },
            { label: "WhatsApp Order Promo", prompt: `Promote ${shopName || "my boutique"} — order trending outfits directly on WhatsApp with home delivery` },
        ];
    }
    if (/tyre|tire|auto|car|bike|spare|garage|mechanic|battery|motor/.test(cat)) {
        return [
            { label: "Spare Parts Offer", prompt: `Marketing video & poster for ${shopName || "my auto shop"} — genuine tyres, batteries & spare parts at best prices` },
            { label: "Free Checkup Promo", prompt: `Special weekend vehicle & tyre checkup offer at ${shopName || "our auto store"}` },
            { label: "New Stock Arrival", prompt: `Announce fresh stock of ${sampleProducts[0] || "car tyres and spare parts"} at ${shopName || "our shop"}` },
        ];
    }
    if (/fitness|gym|coach|wellness|diet|weight|yoga|health/.test(cat)) {
        return [
            { label: "10-Day Fitness Offer", prompt: `Promotional video & flyer for ${shopName || "my fitness coaching"} — morning workouts, home diet plan & 10-day transformation` },
            { label: "Fat Loss Tips Reel", prompt: `Viral Hinglish reel on 3 simple daily habits for healthy weight loss from home` },
            { label: "New Batch Open", prompt: `Announce new morning & evening online fitness batch with personal guidance` },
        ];
    }
    if (/chicken|meat|mutton|fish|bakery|cake|food|restaurant|cafe|kitchen|biryani|sweet/.test(cat)) {
        return [
            { label: "Fresh Daily Promo", prompt: `Create an AI marketing video & flyer for ${shopName || "my food shop"} — fresh hygienic quality & fast home delivery` },
            { label: "Weekend Family Offer", prompt: `Weekend special combo offer at ${shopName || "my shop"} — order on WhatsApp today` },
            { label: "Best Seller Showcase", prompt: `Highlight our top selling ${sampleProducts[0] || "fresh items"} with a friendly AI presenter video` },
        ];
    }
    if (/dental|clinic|doctor|pharma|medical|hospital|skin|salon|beauty|parlour/.test(cat)) {
        return [
            { label: "Appointment Promo", prompt: `Marketing video & poster for ${shopName || "my clinic/salon"} — expert care & easy WhatsApp booking` },
            { label: "Special Checkup Offer", prompt: `Promote a special consultation & care package at ${shopName || "our clinic"} this week` },
            { label: "Care Tips Reel", prompt: `Friendly educational reel sharing 3 quick care tips and inviting viewers to visit ${shopName || "us"}` },
        ];
    }
    if (/creator|influencer|youtube|podcast|vlog|media|digital|coach/.test(cat)) {
        return [
            { label: "Viral Tips Reel", prompt: "Viral Hinglish explainer reel: 3 simple daily habits that double your focus and growth" },
            { label: "Myth vs Reality", prompt: "Creator reel busting the biggest myth in my niche with 3 practical steps" },
            { label: "Collab / Promo", prompt: `Creator promo poster & reel for ${shopName || "my channel"} — open for brand collaborations` },
        ];
    }

    if (shopName && !/^(orva partner store|orva software)$/i.test(shopName.trim())) {
        const itemHint = sampleProducts.length ? ` featuring ${sampleProducts.slice(0, 2).join(" & ")}` : "";
        return [
            { label: "Promote My Shop", prompt: `Create an AI avatar marketing video & poster for ${shopName}${itemHint} to bring more WhatsApp enquiries` },
            { label: "Weekend Offer", prompt: `Special weekend offer reel & flyer for ${shopName} — quality products at best prices` },
            { label: "Creator Tips Reel", prompt: `Helpful 3-step tips reel for ${shopName} customers to build trust and followers` },
        ];
    }

    return [
        { label: "Promote My Shop", prompt: "Meri shop ke liye ek AI avatar marketing video aur poster banakar do — best quality aur WhatsApp order offer" },
        { label: "Creator Viral Reel", prompt: "Content creator Hinglish reel: 3 simple tips that save hours every week" },
        { label: "Weekend Offer", prompt: "Special weekend offer poster & video for my business with WhatsApp contact" },
    ];
}

export async function GET(request) {
    const { user, error: authError } = await getAuthenticatedUser(request);
    if (authError || !user) {
        return NextResponse.json({ error: authError || "Not authenticated." }, { status: 401 });
    }

    const usage = await getPromptStudioUsage(user.id, user);
    const { rawMeta, ...publicUsage } = usage;

    let detectedBusiness = {
        shopName: "",
        category: "",
        city: "",
        sampleProducts: [],
    };

    if (hasSupabaseServiceRoleKey()) {
        try {
            const supabase = createSupabaseServiceRole();
            const [{ data: profile }, { data: prods }] = await Promise.all([
                supabase
                    .from("business_profiles")
                    .select("business_name, category, city")
                    .eq("user_id", user.id)
                    .maybeSingle(),
                supabase
                    .from("products")
                    .select("product_name, name, category")
                    .or(`user_id.eq.${user.id},client_id.eq.${user.id}`)
                    .order("created_at", { ascending: false })
                    .limit(5),
            ]);

            const productList = prods || [];
            const firstProdCat = productList.find((p) => p.category)?.category || "";
            const sampleProducts = productList
                .map((p) => p.product_name || p.name || "")
                .filter(Boolean)
                .slice(0, 4);

            detectedBusiness = {
                shopName: profile?.business_name || "",
                category: profile?.category || firstProdCat || "",
                city: profile?.city || "",
                sampleProducts,
            };
        } catch {
            // Optional profile enrichment
        }
    }

    const quickChips = buildPersonalizedChips(detectedBusiness);

    return NextResponse.json({
        usage: publicUsage,
        detectedBusiness,
        quickChips,
        elevenLabsConfigured: Boolean(process.env.ELEVENLABS_API_KEY),
    });
}
