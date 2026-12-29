import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "../../../lib/supabaseServer";
import { getPromptStudioUsage } from "../../../lib/promptStudioCredits";

export async function GET(request) {
    const { user, error: authError } = await getAuthenticatedUser(request);
    if (authError || !user) {
        return NextResponse.json({ error: authError || "Not authenticated." }, { status: 401 });
    }

    const usage = await getPromptStudioUsage(user.id, user);
    const { rawMeta, ...publicUsage } = usage;
    return NextResponse.json({ usage: publicUsage });
}
