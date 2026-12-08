import { publishCampaignItem, refreshCampaignCompletion } from "./campaigns";
import { IG_CONTAINER_PREFIX } from "./instagramPublishing";
import { nowISTISOString, toISTISOString } from "./istDate";

const STALE_LOCK_MS = 3 * 60 * 1000; // Recover crashed locks after 3 mins
const CONTAINER_EXPIRY_MS = 25 * 60 * 1000; // Recreate expired Meta containers after 25 mins
const RUN_TIME_BUDGET_MS = 22 * 1000; // Stay safely under serverless timeout on every tick

async function recoverStuckCampaignItems(supabase, { clientId = null, campaignId = null } = {}) {
    const staleLockCutoff = toISTISOString(new Date(Date.now() - STALE_LOCK_MS));
    const expiredContainerCutoff = toISTISOString(new Date(Date.now() - CONTAINER_EXPIRY_MS));

    let stuckQuery = supabase
        .from("campaign_items")
        .select("id, external_post_id, updated_at")
        .eq("status", "approved")
        .lte("updated_at", staleLockCutoff);
    if (clientId) stuckQuery = stuckQuery.eq("client_id", clientId);
    if (campaignId) stuckQuery = stuckQuery.eq("campaign_id", campaignId);

    const { data: stuckRows, error } = await stuckQuery.limit(25);
    if (error || !stuckRows?.length) return 0;

    const resetIds = [];
    for (const row of stuckRows) {
        const ext = String(row.external_post_id || "");
        const isActiveContainer = ext.startsWith(IG_CONTAINER_PREFIX);
        if (!isActiveContainer) {
            resetIds.push(row.id);
        } else if (new Date(row.updated_at || 0).getTime() <= new Date(expiredContainerCutoff).getTime()) {
            resetIds.push(row.id);
        }
    }

    if (!resetIds.length) return 0;
    await supabase
        .from("campaign_items")
        .update({
            status: "scheduled",
            external_post_id: null,
            error_message: null,
            updated_at: nowISTISOString(),
        })
        .in("id", resetIds)
        .eq("status", "approved");
    return resetIds.length;
}

export async function publishDueCampaignItems(supabase, options = 10) {
    const normalizedOptions = typeof options === "number" ? { limit: options } : (options || {});
    const limit = Math.max(1, Number(normalizedOptions.limit || 6));
    const deadlineMs = Date.now() + RUN_TIME_BUDGET_MS;

    // 1. Self-heal any orphaned locks or expired Meta containers before running
    await recoverStuckCampaignItems(supabase, {
        clientId: normalizedOptions.clientId || null,
        campaignId: normalizedOptions.campaignId || null,
    }).catch(() => 0);

    const results = [];
    const touchedCampaignIds = new Set();

    // 2. Finalize any active Instagram containers that Meta finished transcoding (fast ~1-2s each)
    let pendingContainerQuery = supabase
        .from("campaign_items")
        .select("*, campaigns!inner(*)")
        .eq("status", "approved")
        .like("external_post_id", `${IG_CONTAINER_PREFIX}%`)
        .in("campaigns.status", ["active", "scheduled"])
        .order("updated_at", { ascending: true });
    if (normalizedOptions.clientId) pendingContainerQuery = pendingContainerQuery.eq("client_id", normalizedOptions.clientId);
    if (normalizedOptions.campaignId) pendingContainerQuery = pendingContainerQuery.eq("campaign_id", normalizedOptions.campaignId);

    const { data: containerItems, error: containerErr } = await pendingContainerQuery.limit(limit);
    if (containerErr && containerErr.code !== "42P01" && containerErr.code !== "42703") {
        throw containerErr;
    }

    for (const item of containerItems || []) {
        if (Date.now() > deadlineMs) break;
        if (item.campaign_id) touchedCampaignIds.add(item.campaign_id);
        try {
            const updated = await publishCampaignItem({ supabase, item, userId: item.client_id, allowAsyncPending: true });
            results.push({
                id: item.id,
                status: updated?._processing ? "processing" : "published",
                item: updated,
            });
        } catch (publishError) {
            await supabase
                .from("campaign_items")
                .update({
                    status: "failed",
                    external_post_id: null,
                    error_message: publishError.message || "Could not finish publishing Instagram Reel.",
                    updated_at: nowISTISOString(),
                })
                .eq("id", item.id);
            results.push({ id: item.id, status: "failed", error: publishError.message || "Could not finish publishing campaign item." });
        }
    }

    // 3. Process newly due scheduled rows within the remaining time budget
    const remainingSlots = Math.max(0, limit - results.length);
    if (remainingSlots > 0 && Date.now() < deadlineMs) {
        let query = supabase
            .from("campaign_items")
            .select("*, campaigns!inner(*)")
            .eq("status", "scheduled")
            .lte("scheduled_at", nowISTISOString())
            .in("campaigns.status", ["active", "scheduled"])
            .order("scheduled_at", { ascending: true });

        if (normalizedOptions.clientId) query = query.eq("client_id", normalizedOptions.clientId);
        if (normalizedOptions.campaignId) query = query.eq("campaign_id", normalizedOptions.campaignId);

        const { data: items, error } = await query.limit(remainingSlots);

        if (error) {
            if (error.code === "42P01" || error.code === "42703") return results;
            throw error;
        }

        for (const item of items || []) {
            if (Date.now() > deadlineMs) break;

            // Atomically claim the scheduled row so concurrent cron + browser ticks never double-post
            const { data: claimed } = await supabase
                .from("campaign_items")
                .update({ status: "approved", updated_at: nowISTISOString() })
                .eq("id", item.id)
                .eq("status", "scheduled")
                .select("id")
                .maybeSingle();
            if (!claimed) continue;

            if (item.campaign_id) touchedCampaignIds.add(item.campaign_id);

            try {
                const updated = await publishCampaignItem({ supabase, item, userId: item.client_id, allowAsyncPending: true });
                results.push({
                    id: item.id,
                    status: updated?._processing ? "processing" : "published",
                    item: updated,
                });
            } catch (publishError) {
                await supabase
                    .from("campaign_items")
                    .update({
                        status: "failed",
                        external_post_id: null,
                        error_message: publishError.message || "Could not publish campaign item.",
                        updated_at: nowISTISOString(),
                    })
                    .eq("id", item.id);
                results.push({ id: item.id, status: "failed", error: publishError.message || "Could not publish campaign item." });
            }
        }
    }

    await Promise.all([...touchedCampaignIds].map((campaignId) => refreshCampaignCompletion(supabase, campaignId).catch(() => null)));

    return results;
}
