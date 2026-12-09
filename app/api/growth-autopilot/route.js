import { NextResponse } from "next/server";
import { publishCampaignItem, refreshCampaignCompletion } from "../../lib/campaigns";
import { publishDueCampaignItems } from "../../lib/campaignAutomation";
import { buildAdDraft, buildAutopilotDrafts, buildHourlyCampaignDrafts, normalizeAutopilotItem } from "../../lib/growthAutopilot";
import { publishDueGrowthAutopilotItems, publishGrowthAutopilotItem } from "../../lib/growthAutopilotPublishing";
import { requireActiveSubscription } from "../../lib/onboarding";
import {
    isInlineImageUrl,
    isInlineVideoUrl,
    uploadProductImageIfNeeded,
    uploadProductVideoIfNeeded,
} from "../../lib/productImageStorage";
import { createSupabaseServiceRole, getAuthenticatedUser, hasSupabaseServiceRoleKey } from "../../lib/supabaseServer";
import { nowISTISOString } from "../../lib/istDate";

export const runtime = "nodejs";
export const maxDuration = 60;

const allowedActions = new Set([
    "generate",
    "schedule_custom",
    "schedule_campaign",
    "reschedule",
    "publish_due",
    "approve",
    "schedule",
    "cancel",
    "publish",
    "mark_failed",
    "pause_automation",
    "resume_automation",
]);

const MAX_SCHEDULE_WINDOW_MS = 90 * 24 * 60 * 60 * 1000; // Up to 90 days ahead for multi-week marketing campaigns
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function isVideoUrl(url = "") {
    const text = String(url || "");
    return /\/video\/upload\//i.test(text) || /\.(mp4|mov|webm|m4v|mkv|avi|3gp|3g2|mpeg|mpg|ogv|wmv|flv|ts|mts)(\?|#|$)/i.test(text);
}

function normalizeCampaignItemForCalendar(row) {
    const contentType = String(row.content_type || "instagram_post").toLowerCase();
    const isFacebook = contentType.startsWith("facebook");
    const isReel = contentType.includes("reel") || isVideoUrl(row.media_url);
    const timeKey = String(row.scheduled_at || row.created_at || "").slice(0, 16);
    const mediaKey = String(row.media_url || row.generated_title || row.id).slice(0, 120);
    return {
        id: `ci:${row.id}`,
        rawId: row.id,
        source: "campaign_item",
        campaign_id: row.campaign_id,
        user_id: row.client_id,
        product_id: row.product_id || null,
        channel: isFacebook ? "facebook_page" : "instagram",
        content_type: isReel ? "reel" : "post",
        format: isReel ? "reel" : "post",
        title: row.generated_title || (isReel ? "Marketing Reel" : "Marketing Post"),
        template_name: isReel ? "reel" : "post",
        caption: row.generated_caption || "",
        hashtags: row.generated_hashtags || "",
        scheduled_for: row.scheduled_at || row.created_at,
        published_at: row.status === "published" ? (row.updated_at || row.scheduled_at) : null,
        status: row.status || "scheduled",
        external_post_id: row.external_post_id || "",
        isProcessingContainer: String(row.external_post_id || "").startsWith("ig_container:"),
        error_message: row.error_message || "",
        automation_paused: row.campaigns?.status === "paused",
        mediaUrl: row.media_url || "",
        slideUrls: [],
        mediaKind: isReel ? "video" : "image",
        groupId: `ci-${row.campaign_id || "m"}-${timeKey}-${mediaKey}`,
        advisorNote: row.campaigns?.name ? `Campaign: ${row.campaigns.name}` : "Marketing Content Campaign",
    };
}

function isWithinActiveCalendarWindow(row) {
    const nowMs = Date.now();
    const sevenDaysAgoMs = nowMs - SEVEN_DAYS_MS;
    const futureCutoffMs = nowMs + MAX_SCHEDULE_WINDOW_MS;

    if (row.status === "published") {
        const publishedRef = new Date(row.published_at || row.scheduled_for || row.updated_at || 0).getTime();
        return Number.isFinite(publishedRef) && publishedRef >= sevenDaysAgoMs;
    }

    // For scheduled / approved / failed / draft items, hide stale history older than 7 days
    const scheduledRef = new Date(row.scheduled_for || row.created_at || 0).getTime();
    if (!Number.isFinite(scheduledRef)) return false;
    return scheduledRef >= sevenDaysAgoMs && scheduledRef <= futureCutoffMs;
}

function tableMissing(error) {
    return error?.code === "42P01" || /growth_autopilot_items/i.test(error?.message || "");
}

function schemaMissing(error) {
    return error?.code === "42703" || /campaign_type|schedule_frequency|posting_mode|automation_paused/i.test(error?.message || "");
}

function cleanAction(value = "") {
    return String(value || "").trim().toLowerCase();
}

function cleanId(value = "") {
    return String(value || "").trim();
}

function cleanMode(value = "") {
    return String(value || "weekly").trim() === "hourly_campaign" ? "hourly_campaign" : "weekly";
}

function cleanPostingMode(value = "") {
    return String(value || "approval_first").trim() === "auto_post" ? "auto_post" : "approval_first";
}

function tableSetupError() {
    return "Weekly Calendar storage is not installed yet. Run scripts/orva-growth-autopilot.sql in Supabase.";
}

async function loadProducts(supabase, userId) {
    const { data, error } = await supabase
        .from("products")
        .select("*")
        .or(`user_id.eq.${userId},client_id.eq.${userId}`)
        .order("created_at", { ascending: false });
    if (error) throw error;
    return data || [];
}

async function loadAutopilotItem(supabase, userId, itemId) {
    const { data, error } = await supabase
        .from("growth_autopilot_items")
        .select("*")
        .eq("id", itemId)
        .eq("user_id", userId)
        .maybeSingle();
    if (error) throw error;
    return data;
}

function validateScheduleTimestamp(rawDate) {
    const parsed = new Date(rawDate || "");
    if (!Number.isFinite(parsed.getTime())) {
        return { ok: false, error: "Choose a valid date and time to schedule." };
    }
    const nowMs = Date.now();
    if (parsed.getTime() < nowMs - 2 * 60 * 1000) {
        return { ok: false, error: "Choose a time in the future." };
    }
    if (parsed.getTime() > nowMs + MAX_SCHEDULE_WINDOW_MS) {
        return { ok: false, error: "Calendar allows scheduling up to 90 days in advance." };
    }
    return { ok: true, iso: parsed.toISOString() };
}

export async function GET(request) {
    const { user, error: authError } = await getAuthenticatedUser(request);
    if (authError || !user) return NextResponse.json({ error: authError || "Not authenticated." }, { status: 401 });
    if (!hasSupabaseServiceRoleKey()) {
        return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY is required before loading Weekly Calendar." }, { status: 503 });
    }

    const supabase = createSupabaseServiceRole();
    try {
        const [products, { data, error }, { data: connRows }, campaignItemsRes] = await Promise.all([
            loadProducts(supabase, user.id),
            supabase
                .from("growth_autopilot_items")
                .select("*")
                .eq("user_id", user.id)
                .neq("status", "cancelled")
                .order("scheduled_for", { ascending: true, nullsFirst: false })
                .order("created_at", { ascending: false }),
            supabase
                .from("social_connections")
                .select("channel, status, external_account_name")
                .eq("user_id", user.id)
                .in("channel", ["instagram", "facebook"]),
            supabase
                .from("campaign_items")
                .select("*, campaigns(id, name, status)")
                .eq("client_id", user.id)
                .neq("status", "removed")
                .neq("status", "cancelled")
                .order("scheduled_at", { ascending: true, nullsFirst: false }),
        ]);

        if (error && !tableMissing(error)) throw error;

        const autopilotItems = (data || [])
            .filter(isWithinActiveCalendarWindow)
            .map((row) => ({
                ...normalizeAutopilotItem(row),
                isProcessingContainer: String(row.external_post_id || "").startsWith("ig_container:"),
                format: row.product_snapshot?.format || (row.content_type === "reel" ? "reel" : "post"),
                mediaUrl: row.product_snapshot?.mediaUrl || row.product_snapshot?.image_url || "",
                slideUrls: row.product_snapshot?.slideUrls || [],
                mediaKind: row.product_snapshot?.mediaKind || (row.content_type === "reel" ? "video" : "image"),
                groupId: row.product_snapshot?.groupId || "",
                advisorNote: row.product_snapshot?.advisorNote || "",
            }));

        const campaignRows = campaignItemsRes?.error ? [] : (campaignItemsRes?.data || []);
        const bridgedCampaignItems = campaignRows
            .map(normalizeCampaignItemForCalendar)
            .filter(isWithinActiveCalendarWindow);

        const storedItems = [...autopilotItems, ...bridgedCampaignItems].sort((a, b) => {
            const ta = new Date(a.scheduled_for || 0).getTime();
            const tb = new Date(b.scheduled_for || 0).getTime();
            return ta - tb;
        });

        const paused = storedItems.some((item) => item.status === "scheduled" && item.automation_paused);

        return NextResponse.json({
            tableReady: !error,
            warning: error ? tableSetupError() : "",
            productsCount: products.length,
            products,
            connections: connRows || [],
            automationPaused: paused,
            items: storedItems,
            adDraft: buildAdDraft(products),
        });
    } catch (error) {
        return NextResponse.json({ error: error.message || "Could not load Weekly Calendar." }, { status: 500 });
    }
}

export async function POST(request) {
    const { user, error: authError } = await getAuthenticatedUser(request);
    if (authError || !user) return NextResponse.json({ error: authError || "Not authenticated." }, { status: 401 });
    if (!hasSupabaseServiceRoleKey()) {
        return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY is required before using Weekly Calendar." }, { status: 503 });
    }

    const body = await request.json().catch(() => ({}));
    const action = cleanAction(body.action);
    if (!allowedActions.has(action)) return NextResponse.json({ error: "Unsupported calendar action." }, { status: 400 });

    const supabase = createSupabaseServiceRole();
    try {
        async function prepareScheduleRows(slot, groupPrefix) {
            const format = ["post", "carousel", "story", "reel"].includes(String(slot.format || "").toLowerCase())
                ? String(slot.format).toLowerCase()
                : "post";

            const timeCheck = validateScheduleTimestamp(slot.scheduledFor);
            if (!timeCheck.ok) return { error: timeCheck.error };

            const requestedChannels = Array.isArray(slot.channels) && slot.channels.length
                ? slot.channels
                : ["instagram"];
            const dbChannels = [...new Set(
                requestedChannels
                    .map((ch) => (ch === "facebook" || ch === "facebook_page" ? "facebook_page" : ch === "instagram" ? "instagram" : null))
                    .filter(Boolean)
            )];
            if (!dbChannels.length) {
                return { error: "Select Instagram, Facebook, or both." };
            }

            const title = String(slot.title || "").trim() || (
                format === "carousel" ? "Scheduled Carousel"
                    : format === "story" ? "Scheduled Story"
                        : format === "reel" ? "Scheduled Reel"
                            : "Scheduled Post"
            );
            const caption = String(slot.caption || "").trim();
            const productId = slot.productId || null;
            const mediaKind = slot.mediaKind === "video" || format === "reel" ? "video" : "image";

            let publicMediaUrl = String(slot.mediaUrl || "").trim();
            let publicSlideUrls = Array.isArray(slot.slideUrls) ? slot.slideUrls.filter(Boolean).slice(0, 10) : [];

            if (format === "carousel") {
                if (publicSlideUrls.length < 2) {
                    return { error: `Pick at least 2 images to schedule "${title}" as a Carousel.` };
                }
                const uploadedSlides = [];
                for (let idx = 0; idx < publicSlideUrls.length; idx += 1) {
                    const src = publicSlideUrls[idx];
                    if (isInlineImageUrl(src)) {
                        uploadedSlides.push(await uploadProductImageIfNeeded(src, {
                            userId: user.id,
                            productId: `cal-carousel-${Date.now()}-${idx}`,
                            label: `carousel-slide-${idx + 1}`,
                        }));
                    } else {
                        uploadedSlides.push(src);
                    }
                }
                publicSlideUrls = uploadedSlides;
                publicMediaUrl = uploadedSlides[0] || publicMediaUrl;
            } else if (format === "reel" || mediaKind === "video") {
                if (!publicMediaUrl) {
                    return { error: `Upload or generate a video before scheduling "${title}".` };
                }
                if (isInlineVideoUrl(publicMediaUrl)) {
                    publicMediaUrl = await uploadProductVideoIfNeeded(publicMediaUrl, {
                        userId: user.id,
                        productId: productId || `cal-video-${Date.now()}`,
                        label: `calendar-${format}`,
                    });
                }
            } else {
                if (!publicMediaUrl && !productId) {
                    return { error: `Choose a product or upload a photo before scheduling "${title}".` };
                }
                if (isInlineImageUrl(publicMediaUrl)) {
                    publicMediaUrl = await uploadProductImageIfNeeded(publicMediaUrl, {
                        userId: user.id,
                        productId: productId || `cal-img-${Date.now()}`,
                        label: `calendar-${format}`,
                    });
                }
            }

            const nowIso = nowISTISOString();
            const groupId = `${groupPrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
            const snapshot = {
                format,
                groupId,
                advisorNote: String(slot.advisorNote || "").trim(),
                mediaUrl: publicMediaUrl,
                image_url: publicMediaUrl,
                videoUrl: mediaKind === "video" ? publicMediaUrl : "",
                slideUrls: publicSlideUrls,
                mediaKind,
                price: Number(slot.price || 0),
                productName: title,
                productIds: Array.isArray(slot.productIds) ? slot.productIds : (productId ? [productId] : []),
            };

            const rows = dbChannels.map((channel) => ({
                user_id: user.id,
                product_id: productId,
                channel,
                content_type: format === "reel" ? "reel" : "post",
                title,
                template_name: format,
                caption,
                scheduled_for: timeCheck.iso,
                campaign_type: "weekly",
                schedule_frequency: "weekly",
                posting_mode: "auto_post",
                automation_paused: false,
                status: "scheduled",
                approval_required: false,
                approved_at: nowIso,
                product_snapshot: snapshot,
            }));

            return { rows, dbChannels, format, title, scheduledFor: timeCheck.iso };
        }

        if (action === "schedule_custom") {
            const access = await requireActiveSubscription(user.id);
            if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status || 403 });

            const prepared = await prepareScheduleRows(body, "slot");
            if (prepared.error) return NextResponse.json({ error: prepared.error }, { status: 400 });

            // Prevent accidental duplicate inserts for the exact same title, channel & scheduled time
            const { data: existingDupes } = await supabase
                .from("growth_autopilot_items")
                .select("id, channel")
                .eq("user_id", user.id)
                .eq("status", "scheduled")
                .eq("title", prepared.title)
                .eq("scheduled_for", prepared.scheduledFor);

            const existingChannels = new Set((existingDupes || []).map((row) => row.channel));
            const rowsToInsert = prepared.rows.filter((row) => !existingChannels.has(row.channel));

            if (!rowsToInsert.length) {
                return NextResponse.json({
                    message: "This post is already scheduled for that exact date and time.",
                    items: [],
                }, { status: 200 });
            }

            const { data, error } = await supabase
                .from("growth_autopilot_items")
                .insert(rowsToInsert)
                .select("*");

            if (error) {
                if (tableMissing(error) || schemaMissing(error)) return NextResponse.json({ error: tableSetupError() }, { status: 503 });
                throw error;
            }

            return NextResponse.json({
                message: `Scheduled ${prepared.format} for ${prepared.dbChannels.map((c) => (c === "instagram" ? "Instagram" : "Facebook")).join(" & ")}!`,
                items: (data || []).map(normalizeAutopilotItem),
            }, { status: 201 });
        }

        if (action === "schedule_campaign") {
            const access = await requireActiveSubscription(user.id);
            if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status || 403 });

            const rawSlots = Array.isArray(body.slots) ? body.slots.slice(0, 21) : [];
            if (!rawSlots.length) {
                return NextResponse.json({ error: "Select at least 1 post in your campaign plan before starting." }, { status: 400 });
            }

            const allRows = [];
            for (let i = 0; i < rawSlots.length; i += 1) {
                const prepared = await prepareScheduleRows(rawSlots[i], `camp-${i + 1}`);
                if (prepared.error) {
                    return NextResponse.json({ error: `Slot ${i + 1}: ${prepared.error}` }, { status: 400 });
                }
                allRows.push(...prepared.rows);
            }

            const { data, error } = await supabase
                .from("growth_autopilot_items")
                .insert(allRows)
                .select("*");

            if (error) {
                if (tableMissing(error) || schemaMissing(error)) return NextResponse.json({ error: tableSetupError() }, { status: 503 });
                throw error;
            }

            return NextResponse.json({
                message: `Campaign started! ${rawSlots.length} scheduled ${rawSlots.length === 1 ? "post" : "posts"} added to your 7-day calendar.`,
                items: (data || []).map(normalizeAutopilotItem),
            }, { status: 201 });
        }

        if (action === "publish_due") {
            const access = await requireActiveSubscription(user.id);
            if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status || 403 });
            const [gaDue, ciDue] = await Promise.all([
                publishDueGrowthAutopilotItems(supabase, 4, user.id),
                publishDueCampaignItems(supabase, { clientId: user.id, limit: 4 }).catch(() => []),
            ]);
            const dueResults = [...gaDue, ...ciDue];
            const publishedCount = dueResults.filter((r) => r.status === "published").length;
            const processingCount = dueResults.filter((r) => r.status === "processing").length;
            const failedItems = dueResults.filter((r) => r.status === "failed");
            const firstErr = failedItems[0]?.error ? ` Reason: ${failedItems[0].error}` : "";

            let msg = "No posts are due right now — upcoming posts will publish automatically at their scheduled IST time.";
            if (dueResults.length) {
                const parts = [];
                if (publishedCount) parts.push(`${publishedCount} posted`);
                if (processingCount) parts.push(`${processingCount} Reel(s) processing on Instagram (auto-finishing shortly)`);
                if (failedItems.length) parts.push(`${failedItems.length} failed`);
                msg = `Pipeline update: ${parts.join(" · ")}.${firstErr}`;
            }

            return NextResponse.json({
                publishedCount,
                processingCount,
                failedCount: failedItems.length,
                message: msg,
                results: dueResults,
            });
        }

        if (action === "generate") {
            const products = await loadProducts(supabase, user.id);
            const mode = cleanMode(body.mode);
            const postingMode = cleanPostingMode(body.postingMode);
            const plan = mode === "hourly_campaign" ? buildHourlyCampaignDrafts(products) : buildAutopilotDrafts(products);
            const createdAt = nowISTISOString();
            const drafts = plan.map((item) => ({
                user_id: user.id,
                product_id: item.product_id,
                channel: item.channel,
                content_type: item.content_type,
                title: item.title,
                template_name: item.template_name,
                caption: item.caption,
                hashtags: item.hashtags,
                offer_text: item.offer_text,
                scheduled_for: item.scheduled_for,
                campaign_type: item.campaign_type || mode,
                schedule_frequency: item.schedule_frequency || (mode === "hourly_campaign" ? "hourly" : "weekly"),
                posting_mode: postingMode,
                automation_paused: false,
                status: postingMode === "auto_post" && item.channel !== "whatsapp_message" ? "scheduled" : "draft",
                approval_required: postingMode !== "auto_post",
                approved_at: postingMode === "auto_post" && item.channel !== "whatsapp_message" ? createdAt : null,
                product_snapshot: item.product_snapshot,
            }));
            if (!drafts.length) return NextResponse.json({ error: "Add products before generating a weekly plan." }, { status: 400 });

            const { data, error } = await supabase
                .from("growth_autopilot_items")
                .insert(drafts)
                .select("*");
            if (error) {
                if (tableMissing(error) || schemaMissing(error)) return NextResponse.json({ error: tableSetupError() }, { status: 503 });
                throw error;
            }
            return NextResponse.json({
                message: "Your 7-day plan is ready on the calendar!",
                items: (data || []).map(normalizeAutopilotItem),
            }, { status: 201 });
        }

        if (action === "pause_automation" || action === "resume_automation") {
            const shouldPause = action === "pause_automation";
            const { data, error } = await supabase
                .from("growth_autopilot_items")
                .update({
                    automation_paused: shouldPause,
                    updated_at: nowISTISOString(),
                })
                .eq("user_id", user.id)
                .eq("posting_mode", "auto_post")
                .in("status", ["scheduled", "approved", "draft"])
                .select("*");
            if (error && !tableMissing(error)) {
                if (schemaMissing(error)) return NextResponse.json({ error: tableSetupError() }, { status: 503 });
                throw error;
            }
            // Also pause/resume Marketing Content campaigns cleanly
            await supabase
                .from("campaigns")
                .update({
                    status: shouldPause ? "paused" : "active",
                    updated_at: nowISTISOString(),
                })
                .eq("client_id", user.id)
                .in("status", shouldPause ? ["active", "scheduled"] : ["paused"])
                .then(() => null, () => null);
            return NextResponse.json({
                message: shouldPause
                    ? "Auto-posting paused. Your scheduled calendar is saved and won't post until resumed."
                    : "Auto-posting resumed! ORVA will publish scheduled items automatically.",
                items: (data || []).map(normalizeAutopilotItem),
            });
        }

        const requestedIds = Array.isArray(body.itemIds)
            ? body.itemIds.map(cleanId).filter(Boolean)
            : [];
        const itemId = cleanId(body.itemId || body.id || requestedIds[0]);
        const targetIds = requestedIds.length ? [...new Set(requestedIds)] : (itemId ? [itemId] : []);
        if (!targetIds.length) return NextResponse.json({ error: "Choose a calendar item." }, { status: 400 });

        const ciTargetIds = targetIds.filter((id) => id.startsWith("ci:")).map((id) => id.slice(3)).filter(Boolean);
        const gaTargetIds = targetIds.filter((id) => !id.startsWith("ci:"));

        if (action === "reschedule") {
            const timeCheck = validateScheduleTimestamp(body.scheduledFor);
            if (!timeCheck.ok) return NextResponse.json({ error: timeCheck.error }, { status: 400 });

            let updatedGa = [];
            if (gaTargetIds.length) {
                const { data, error } = await supabase
                    .from("growth_autopilot_items")
                    .update({
                        scheduled_for: timeCheck.iso,
                        status: "scheduled",
                        posting_mode: "auto_post",
                        external_post_id: null,
                        error_message: null,
                        updated_at: nowISTISOString(),
                    })
                    .in("id", gaTargetIds)
                    .eq("user_id", user.id)
                    .neq("status", "published")
                    .select("*");
                if (error) throw error;
                updatedGa = (data || []).map(normalizeAutopilotItem);
            }
            if (ciTargetIds.length) {
                const { error: ciErr } = await supabase
                    .from("campaign_items")
                    .update({
                        scheduled_at: timeCheck.iso,
                        status: "scheduled",
                        external_post_id: null,
                        error_message: null,
                        updated_at: nowISTISOString(),
                    })
                    .in("id", ciTargetIds)
                    .eq("client_id", user.id)
                    .neq("status", "published");
                if (ciErr) throw ciErr;
            }
            return NextResponse.json({ message: "Post rescheduled on your calendar.", items: updatedGa });
        }

        if (action === "cancel") {
            let updatedGa = [];
            if (gaTargetIds.length) {
                const { data, error } = await supabase
                    .from("growth_autopilot_items")
                    .update({
                        status: "cancelled",
                        updated_at: nowISTISOString(),
                    })
                    .in("id", gaTargetIds)
                    .eq("user_id", user.id)
                    .select("*");
                if (error) throw error;
                updatedGa = (data || []).map(normalizeAutopilotItem);
            }
            if (ciTargetIds.length) {
                const { error: ciErr } = await supabase
                    .from("campaign_items")
                    .update({
                        status: "removed",
                        updated_at: nowISTISOString(),
                    })
                    .in("id", ciTargetIds)
                    .eq("client_id", user.id);
                if (ciErr) throw ciErr;
            }
            return NextResponse.json({ message: "Removed from your Calendar.", items: updatedGa });
        }

        if (action === "publish") {
            const access = await requireActiveSubscription(user.id);
            if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status || 403 });

            const published = [];
            const processing = [];
            const errors = [];

            if (gaTargetIds.length) {
                const { data: targetRows, error: loadErr } = await supabase
                    .from("growth_autopilot_items")
                    .select("*")
                    .in("id", gaTargetIds)
                    .eq("user_id", user.id);
                if (loadErr) throw loadErr;
                const pendingRows = (targetRows || []).filter((r) => r.status !== "published");
                for (const row of pendingRows) {
                    try {
                        const updated = await publishGrowthAutopilotItem({ supabase, userId: user.id, item: row, allowAsyncPending: true });
                        if (updated?._processing) {
                            processing.push(normalizeAutopilotItem(updated));
                        } else {
                            published.push(normalizeAutopilotItem(updated));
                        }
                    } catch (publishError) {
                        const errMsg = publishError.message || "Could not publish item.";
                        errors.push(`${row.channel === "facebook_page" ? "Facebook Page" : "Instagram"}: ${errMsg}`);
                        await supabase
                            .from("growth_autopilot_items")
                            .update({
                                status: "failed",
                                external_post_id: null,
                                error_message: errMsg,
                                updated_at: nowISTISOString(),
                            })
                            .eq("id", row.id)
                            .eq("user_id", user.id);
                    }
                }
            }

            if (ciTargetIds.length) {
                const { data: ciRows, error: ciLoadErr } = await supabase
                    .from("campaign_items")
                    .select("*, campaigns(*)")
                    .in("id", ciTargetIds)
                    .eq("client_id", user.id);
                if (ciLoadErr) throw ciLoadErr;
                const pendingCiRows = (ciRows || []).filter((r) => r.status !== "published");
                const touchedCampaigns = new Set();
                for (const row of pendingCiRows) {
                    try {
                        const updated = await publishCampaignItem({ supabase, item: row, userId: user.id, allowAsyncPending: true });
                        if (updated?._processing) {
                            processing.push(normalizeCampaignItemForCalendar(updated));
                        } else {
                            published.push(normalizeCampaignItemForCalendar(updated));
                        }
                        if (row.campaign_id) touchedCampaigns.add(row.campaign_id);
                    } catch (publishError) {
                        const errMsg = publishError.message || "Could not publish campaign item.";
                        const chName = String(row.content_type || "").startsWith("facebook") ? "Facebook Page" : "Instagram";
                        errors.push(`${chName}: ${errMsg}`);
                        await supabase
                            .from("campaign_items")
                            .update({
                                status: "failed",
                                external_post_id: null,
                                error_message: errMsg,
                                updated_at: nowISTISOString(),
                            })
                            .eq("id", row.id)
                            .eq("client_id", user.id);
                    }
                }
                await Promise.all([...touchedCampaigns].map((cId) => refreshCampaignCompletion(supabase, cId).catch(() => null)));
            }

            if (!published.length && !processing.length && !errors.length) {
                return NextResponse.json({ error: "This item is already published." }, { status: 400 });
            }
            if (!published.length && !processing.length && errors.length) {
                return NextResponse.json({ error: errors.join(" · ") }, { status: 502 });
            }
            const summaryParts = [];
            if (published.length) summaryParts.push(`Posted ${published.length} platform${published.length === 1 ? "" : "s"}`);
            if (processing.length) summaryParts.push(`${processing.length} Reel processing on Instagram (ORVA will auto-finish in ~30s)`);
            if (errors.length) summaryParts.push(`Note: ${errors.join(" · ")}`);
            return NextResponse.json({
                publishedCount: published.length,
                processingCount: processing.length,
                failedCount: errors.length,
                message: summaryParts.join(" · ") || "Published successfully!",
                items: [...published, ...processing],
            }, { status: 201 });
        }

        const item = await loadAutopilotItem(supabase, user.id, itemId);
        if (!item) return NextResponse.json({ error: "Scheduled item not found." }, { status: 404 });

        const updates = { updated_at: nowISTISOString() };
        if (action === "approve") {
            updates.status = "approved";
            updates.approved_at = nowISTISOString();
        }
        if (action === "schedule") {
            updates.status = "scheduled";
            updates.posting_mode = "auto_post";
            updates.scheduled_for = body.scheduledFor || item.scheduled_for || nowISTISOString();
            updates.approved_at = item.approved_at || nowISTISOString();
        }
        if (action === "mark_failed") {
            updates.status = "failed";
            updates.error_message = String(body.error || "Marked failed.").trim();
        }

        const { data, error } = await supabase
            .from("growth_autopilot_items")
            .update(updates)
            .eq("id", item.id)
            .eq("user_id", user.id)
            .select("*")
            .single();
        if (error) throw error;

        return NextResponse.json({ message: "Weekly Calendar updated.", item: normalizeAutopilotItem(data) });
    } catch (error) {
        if (tableMissing(error) || schemaMissing(error)) return NextResponse.json({ error: tableSetupError() }, { status: 503 });
        return NextResponse.json({ error: error.message || "Could not update Weekly Calendar." }, { status: 500 });
    }
}
