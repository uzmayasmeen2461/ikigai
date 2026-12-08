import { NextResponse } from "next/server";
import { autoApproveStaleSubmissions, refreshSlaStatuses } from "../../../lib/automation";
import { publishDueCampaignItems } from "../../../lib/campaignAutomation";
import { publishDueGrowthAutopilotItems } from "../../../lib/growthAutopilotPublishing";
import { createSupabaseServiceRole, hasSupabaseServiceRoleKey } from "../../../lib/supabaseServer";

export const runtime = "nodejs";
export const maxDuration = 60;

function isAuthorizedAutomationRequest(request) {
    const expectedSecrets = [process.env.AUTOMATION_SECRET, process.env.CRON_SECRET].filter(Boolean);
    if (!expectedSecrets.length) return false;
    const secret = request.headers.get("x-automation-secret");
    const authorization = request.headers.get("authorization") || "";
    return expectedSecrets.includes(secret) || expectedSecrets.some((value) => authorization === `Bearer ${value}`);
}

async function runAutomation(request) {
    if (!isAuthorizedAutomationRequest(request)) {
        return NextResponse.json({ error: "Unauthorized automation run." }, { status: 401 });
    }

    if (!hasSupabaseServiceRoleKey() || !process.env.NEXT_PUBLIC_SUPABASE_URL) {
        console.error("ORVA automation database configuration is missing.");
        return NextResponse.json({ error: "Automation database configuration is missing." }, { status: 503 });
    }

    let supabase;
    try {
        supabase = createSupabaseServiceRole();
    } catch {
        console.error("ORVA automation database client could not initialize.");
        return NextResponse.json({ error: "Automation database client could not initialize." }, { status: 503 });
    }

    const tasks = [
        ["sla", () => refreshSlaStatuses(supabase)],
        ["auto_approval", () => autoApproveStaleSubmissions(supabase)],
        ["growth_autopilot", () => publishDueGrowthAutopilotItems(supabase, 4)],
        ["campaigns", () => publishDueCampaignItems(supabase, { limit: 4 })],
    ];
    const failures = [];
    const [slaUpdates, autoApproved, growthAutopilot, campaignItems] = await Promise.all(tasks.map(async ([name, run]) => {
        try {
            return await run();
        } catch (error) {
            const code = typeof error?.code === "string" && /^[A-Z0-9_]{3,12}$/.test(error.code) ? error.code : "UNKNOWN";
            console.error("ORVA automation task failed", { task: name, code });
            failures.push(name);
            return [];
        }
    }));

    return NextResponse.json({
        success: failures.length === 0,
        failed_tasks: failures,
        sla_updates: slaUpdates.length,
        auto_approved: autoApproved.length,
        growth_autopilot_published: growthAutopilot.filter((item) => item.status === "published").length,
        growth_autopilot_processing: growthAutopilot.filter((item) => item.status === "processing").length,
        growth_autopilot_failed: growthAutopilot.filter((item) => item.status === "failed").length,
        campaign_posts_published: campaignItems.filter((item) => item.status === "published").length,
        campaign_posts_processing: campaignItems.filter((item) => item.status === "processing").length,
        campaign_posts_failed: campaignItems.filter((item) => item.status === "failed").length,
    }, { status: failures.some((name) => name === "growth_autopilot" || name === "campaigns") ? 503 : 200 });
}

export async function POST(request) {
    return runAutomation(request);
}

export async function GET(request) {
    return runAutomation(request);
}
