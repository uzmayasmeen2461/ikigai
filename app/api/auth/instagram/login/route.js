import { NextResponse } from "next/server";
import { getAuthenticatedUser, hasSupabaseServiceRoleKey } from "../../../../lib/supabaseServer";
import { beginInstagramLogin } from "../../../../lib/socialConnections";

export async function GET(request) {
    const { user, error: authError } = await getAuthenticatedUser(request);
    if (authError || !user) {
        return NextResponse.json({ error: authError || "Not authenticated." }, { status: 401 });
    }

    if (!hasSupabaseServiceRoleKey()) {
        return NextResponse.json({ error: "Add SUPABASE_SERVICE_ROLE_KEY to the server environment before connecting Instagram." }, { status: 503 });
    }

    try {
        const url = new URL(request.url);
        const forceSwitch = url.searchParams.get("switch") === "1";
        const authorizationUrl = await beginInstagramLogin(user.id, url.origin, { forceSwitch });
        return NextResponse.json({ authorization_url: authorizationUrl });
    } catch (error) {
        return NextResponse.json({ error: error.message || "Could not start Instagram Business Login." }, { status: 500 });
    }
}
