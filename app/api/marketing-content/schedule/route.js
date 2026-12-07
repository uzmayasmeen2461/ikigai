import { NextResponse } from "next/server";
import { cleanPlatforms, platformOptions, refreshCampaignCompletion } from "../../../lib/campaigns";
import { publishDueCampaignItems } from "../../../lib/campaignAutomation";
import { nowISTISOString } from "../../../lib/istDate";
import { uploadProductImageIfNeeded } from "../../../lib/productImageStorage";
import { requireActiveSubscription } from "../../../lib/onboarding";
import { campaignsSetupError, isCampaignSchemaError, requireCampaignRequest } from "../../campaigns/_shared";

export const runtime = "nodejs";
export const maxDuration = 60;

const POST_INTERVAL_MINUTES = 30;

function datetimeLocalToIST(value = "") {
    const text = String(value || "").trim();
    if (!text) return null;
    if (/[zZ]|[+-]\d{2}:\d{2}$/.test(text)) return text;
    return `${text.length === 16 ? `${text}:00` : text}.000+05:30`;
}

function pad(value) {
    return String(value).padStart(2, "0");
}

function addMinutesToISTTimestamp(value, minutes = 0) {
    const base = new Date(value || nowISTISOString());
    const next = new Date(base.getTime() + minutes * 60000);
    const ist = new Date(next.getTime() + 5.5 * 60 * 60 * 1000);
    return `${ist.getUTCFullYear()}-${pad(ist.getUTCMonth() + 1)}-${pad(ist.getUTCDate())}T${pad(ist.getUTCHours())}:${pad(ist.getUTCMinutes())}:00.000+05:30`;
}

function dateOnly(value = "") {
    const text = String(value || "");
    return text ? text.slice(0, 10) : nowISTISOString().slice(0, 10);
}

function postCaption(post = {}) {
    return [
        post.caption,
        post.cta,
        post.link ? `Link: ${post.link}` : "",
        post.hashtags,
    ].filter(Boolean).join("\n\n");
}

function platformChannel(contentType = "instagram_post") {
    return platformOptions.find((item) => item.id === contentType)?.channel || "instagram";
}

export async function POST(request) {
    const auth = await requireCampaignRequest(request);
    if (auth.errorResponse) return auth.errorResponse;
    const { user, supabase } = auth;

    try {
        const body = await request.json().catch(() => ({}));
        const quickPost = body.quickPost === true;
        const posts = Array.isArray(body.posts)
            ? body.posts.filter((post) => {
                const media = post?.videoUrl || post?.mediaUrl || post?.imageUrl;
                return Boolean(media) && (quickPost || post.caption);
            })
            : [];
        const requestedPlatforms = [...new Set(Array.isArray(body.selectedPlatforms) ? body.selectedPlatforms : [])];
        if (quickPost) {
            const date = posts[0]?.scheduledFor;
            if (posts.length !== 1 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(posts[0].imageUrl) ||
                posts[0].imageUrl.length > 2_800_000 || !requestedPlatforms.length ||
                requestedPlatforms.some((platform) => !["facebook_post", "instagram_post"].includes(platform)) ||
                (date && (typeof date !== "string" || !date.endsWith("Z") || !Number.isFinite(Date.parse(date)) || Date.parse(date) <= Date.now()))) {
                return NextResponse.json({ error: "Choose a photo, a destination, and a future date if scheduling." }, { status: 400 });
            }
            const access = await requireActiveSubscription(user.id);
            if (!access.ok) return NextResponse.json({ error: access.error || "Activate your ORVA plan to publish or schedule posts." }, { status: 403 });
        }
        if (!posts.length) {
            return NextResponse.json({ error: "Add at least one marketing image, video, or reel with a caption before launching your campaign." }, { status: 400 });
        }

        const selectedPlatforms = cleanPlatforms(quickPost ? requestedPlatforms : body.selectedPlatforms, { publishableOnly: true });
        const quickImageUrl = quickPost ? await uploadProductImageIfNeeded(posts[0].imageUrl, { userId: user.id, label: "quick-post" }) : null;
        const baseScheduledAt = datetimeLocalToIST(posts.find((post) => post.scheduledFor)?.scheduledFor) || nowISTISOString();
        const postsWithSchedule = posts.map((post, index) => ({
            ...post,
            mediaKind: post.mediaKind === "video" || Boolean(post.videoUrl) ? "video" : "image",
            scheduledFor: datetimeLocalToIST(post.scheduledFor) || addMinutesToISTTimestamp(baseScheduledAt, index * POST_INTERVAL_MINUTES),
        }));
        const scheduledValues = postsWithSchedule.map((post) => post.scheduledFor).filter(Boolean);
        const hasScheduledPosts = scheduledValues.length > 0;
        const startDate = scheduledValues.length ? dateOnly(scheduledValues[0]) : nowISTISOString().slice(0, 10);
        const endDate = scheduledValues.length ? dateOnly(scheduledValues[scheduledValues.length - 1]) : startDate;

        const videoCount = postsWithSchedule.filter((p) => p.mediaKind === "video").length;
        const imageCount = postsWithSchedule.length - videoCount;

        const { data: campaign, error: campaignError } = await supabase
            .from("campaigns")
            .insert({
                client_id: user.id,
                name: String(body.name || "Marketing Content Campaign").trim(),
                campaign_type: "weekly",
                goal: "brand_awareness",
                status: hasScheduledPosts ? "active" : "generated",
                start_date: startDate,
                end_date: endDate,
                posting_window_start: "10:00",
                posting_window_end: "20:00",
                approval_mode: "ask_before_posting",
                selected_platforms: selectedPlatforms,
                settings: {
                    source: quickPost ? "quick_photo_post" : "marketing_content_upload",
                    postCount: postsWithSchedule.length,
                    imageCount,
                    videoCount,
                    scheduleIntervalMinutes: POST_INTERVAL_MINUTES,
                    note: "Marketing content campaign (images, videos & reels) designed in ORVA.",
                },
            })
            .select("*")
            .single();

        if (campaignError) {
            if (isCampaignSchemaError(campaignError)) return NextResponse.json({ error: campaignsSetupError() }, { status: 503 });
            throw campaignError;
        }

        const wantInstagram = selectedPlatforms.some((p) => p.startsWith("instagram"));
        const wantFacebook = selectedPlatforms.some((p) => p.startsWith("facebook"));
        const activeChannels = [];
        if (wantInstagram) activeChannels.push("instagram");
        if (wantFacebook) activeChannels.push("facebook");
        if (!activeChannels.length) activeChannels.push("instagram");

        const campaignItems = [];
        if (quickPost) {
            for (let index = 0; index < selectedPlatforms.length; index += 1) {
                const post = postsWithSchedule[0];
                const contentType = selectedPlatforms[index] || "instagram_post";
                campaignItems.push({
                    campaign_id: campaign.id,
                    client_id: user.id,
                    product_id: null,
                    content_type: contentType,
                    platforms: [platformChannel(contentType)],
                    scheduled_at: post.scheduledFor,
                    status: post.scheduledFor ? "scheduled" : "draft",
                    generated_title: post.title || "Quick Photo Post",
                    generated_caption: postCaption(post),
                    generated_hashtags: post.hashtags || "",
                    generated_cta: post.cta || "",
                    media_url: quickImageUrl,
                });
            }
        } else {
            for (let index = 0; index < postsWithSchedule.length; index += 1) {
                const post = postsWithSchedule[index];
                const isVideo = post.mediaKind === "video";
                const publicMediaUrl = isVideo
                    ? String(post.videoUrl || post.mediaUrl || "").trim()
                    : await uploadProductImageIfNeeded(post.imageUrl || post.mediaUrl, {
                        userId: user.id,
                        productId: `marketing-${campaign.id}`,
                        label: post.title || `marketing-content-${index + 1}`,
                    });
                if (!publicMediaUrl) continue;

                for (const channel of activeChannels) {
                    const contentType = isVideo
                        ? (channel === "facebook" ? "facebook_reel" : "instagram_reel")
                        : (channel === "facebook" ? "facebook_post" : "instagram_post");
                    campaignItems.push({
                        campaign_id: campaign.id,
                        client_id: user.id,
                        product_id: null,
                        content_type: contentType,
                        platforms: [platformChannel(contentType)],
                        scheduled_at: post.scheduledFor,
                        status: post.scheduledFor ? "scheduled" : "draft",
                        generated_title: post.title || `Marketing ${isVideo ? "Reel" : "Post"} ${index + 1}`,
                        generated_caption: postCaption(post),
                        generated_hashtags: post.hashtags || "",
                        generated_cta: post.cta || "",
                        media_url: publicMediaUrl,
                    });
                }
            }
        }

        const { data: items, error: itemsError } = await supabase
            .from("campaign_items")
            .insert(campaignItems)
            .select("*");
        if (itemsError) {
            if (isCampaignSchemaError(itemsError)) return NextResponse.json({ error: campaignsSetupError() }, { status: 503 });
            throw itemsError;
        }

        const publishResults = hasScheduledPosts && !(quickPost && posts[0].scheduledFor)
            ? await publishDueCampaignItems(supabase, {
                campaignId: campaign.id,
                clientId: user.id,
                limit: Math.max(1, campaignItems.length),
            })
            : [];
        const published = publishResults.filter((item) => item.status === "published").length;
        const failed = publishResults.filter((item) => item.status === "failed").length;
        const completedCampaign = await refreshCampaignCompletion(supabase, campaign.id);
        const { data: refreshedItems, error: refreshError } = await supabase
            .from("campaign_items")
            .select("*")
            .eq("campaign_id", campaign.id)
            .eq("client_id", user.id)
            .neq("status", "removed")
            .order("scheduled_at", { ascending: true });
        if (refreshError) throw refreshError;

        return NextResponse.json({
            campaign: completedCampaign || campaign,
            items: refreshedItems || items || [],
            published,
            failed,
            message: hasScheduledPosts
                ? published
                    ? `${published} due marketing item${published === 1 ? "" : "s"} published now. Remaining posts & reels are scheduled on your Weekly Calendar.`
                    : "Marketing content campaign designed & scheduled on your Weekly Calendar!"
                : "Marketing content saved as draft items in Growth Autopilot.",
        }, { status: 201 });
    } catch (error) {
        return NextResponse.json({ error: error.message || "Could not save marketing posts to Growth Autopilot." }, { status: 500 });
    }
}
