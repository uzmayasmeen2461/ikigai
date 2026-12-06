import { NextResponse } from "next/server";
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

const MAX_SCHEDULE_WINDOW_MS = 7.5 * 24 * 60 * 60 * 1000; // Next 7 days
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function isWithinActiveCalendarWindow(row) {
    const nowMs = Date.now();
    const sevenDaysAgoMs = nowMs - SEVEN_DAYS_MS;
    const sevenDaysAheadMs = nowMs + MAX_SCHEDULE_WINDOW_MS;

    if (row.status === "published") {
        const publishedRef = new Date(row.published_at || row.scheduled_for || row.updated_at || 0).getTime();
        return Number.isFinite(publishedRef) && publishedRef >= sevenDaysAgoMs;
    }

    // For scheduled / approved / failed / draft items, hide stale history older than 7 days
    const scheduledRef = new Date(row.scheduled_for || row.created_at || 0).getTime();
    if (!Number.isFinite(scheduledRef)) return false;
    return scheduledRef >= sevenDaysAgoMs && scheduledRef <= sevenDaysAheadMs;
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
        return { ok: false, error: "Weekly Calendar allows scheduling up to 7 days in advance." };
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
        const [products, { data, error }, { data: connRows }] = await Promise.all([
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
        ]);

        if (error && !tableMissing(error)) throw error;

        const storedItems = (data || [])
            .filter(isWithinActiveCalendarWindow)
            .map((row) => ({
                ...normalizeAutopilotItem(row),
                format: row.product_snapshot?.format || (row.content_type === "reel" ? "reel" : "post"),
                mediaUrl: row.product_snapshot?.mediaUrl || row.product_snapshot?.image_url || "",
                slideUrls: row.product_snapshot?.slideUrls || [],
                mediaKind: row.product_snapshot?.mediaKind || (row.content_type === "reel" ? "video" : "image"),
                groupId: row.product_snapshot?.groupId || "",
                advisorNote: row.product_snapshot?.advisorNote || "",
            }));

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
            const dueResults = await publishDueGrowthAutopilotItems(supabase, 10, user.id);
            const publishedCount = dueResults.filter((r) => r.status === "published").length;
            const failedCount = dueResults.filter((r) => r.status === "failed").length;
            return NextResponse.json({
                message: dueResults.length
                    ? `Checked due posts: ${publishedCount} published${failedCount ? `, ${failedCount} failed` : ""}.`
                    : "No posts are due right now — upcoming posts will publish automatically at their scheduled time.",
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
            if (error) {
                if (tableMissing(error) || schemaMissing(error)) return NextResponse.json({ error: tableSetupError() }, { status: 503 });
                throw error;
            }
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

        if (action === "reschedule") {
            const timeCheck = validateScheduleTimestamp(body.scheduledFor);
            if (!timeCheck.ok) return NextResponse.json({ error: timeCheck.error }, { status: 400 });

            const { data, error } = await supabase
                .from("growth_autopilot_items")
                .update({
                    scheduled_for: timeCheck.iso,
                    status: "scheduled",
                    posting_mode: "auto_post",
                    error_message: null,
                    updated_at: nowISTISOString(),
                })
                .in("id", targetIds)
                .eq("user_id", user.id)
                .neq("status", "published")
                .select("*");
            if (error) throw error;
            return NextResponse.json({ message: "Post rescheduled on your calendar.", items: (data || []).map(normalizeAutopilotItem) });
        }

        if (action === "cancel") {
            const { data, error } = await supabase
                .from("growth_autopilot_items")
                .update({
                    status: "cancelled",
                    updated_at: nowISTISOString(),
                })
                .in("id", targetIds)
                .eq("user_id", user.id)
                .select("*");
            if (error) throw error;
            return NextResponse.json({ message: "Removed from your Weekly Calendar.", items: (data || []).map(normalizeAutopilotItem) });
        }

        if (action === "publish") {
            const access = await requireActiveSubscription(user.id);
            if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status || 403 });

            const { data: targetRows, error: loadErr } = await supabase
                .from("growth_autopilot_items")
                .select("*")
                .in("id", targetIds)
                .eq("user_id", user.id);
            if (loadErr) throw loadErr;
            const pendingRows = (targetRows || []).filter((r) => r.status !== "published");
            if (!pendingRows.length) return NextResponse.json({ error: "This item is already published." }, { status: 400 });

            const published = [];
            const errors = [];
            for (const row of pendingRows) {
                try {
                    const updated = await publishGrowthAutopilotItem({ supabase, userId: user.id, item: row });
                    published.push(normalizeAutopilotItem(updated));
                } catch (publishError) {
                    const errMsg = publishError.message || "Could not publish item.";
                    errors.push(`${row.channel === "facebook_page" ? "Facebook Page" : "Instagram"}: ${errMsg}`);
                    await supabase
                        .from("growth_autopilot_items")
                        .update({
                            status: "failed",
                            error_message: errMsg,
                            updated_at: nowISTISOString(),
                        })
                        .eq("id", row.id)
                        .eq("user_id", user.id);
                }
            }

            if (!published.length && errors.length) {
                return NextResponse.json({ error: errors.join(" · ") }, { status: 502 });
            }
            return NextResponse.json({
                message: errors.length
                    ? `Published ${published.length} platform(s). Note: ${errors.join(" · ")}`
                    : "Published successfully!",
                items: published,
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
