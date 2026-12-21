import { Suspense } from "react";
import { AuthGate } from "../../../components/AuthGate";
import { DashboardShell } from "../../../components/DashboardShell";
import { AiTeammatesHub } from "../../../components/client/AiTeammatesHub";

export const metadata = {
    title: "AI Teammates Hub — ORVA",
    description:
        "Magic Ads Studio, 24/7 Social & Review Responder, ORVA Marketing Brain, and WhatsApp Offer Builder connected to your live product catalog.",
};

export default function DashboardAiTeammatesPage() {
    return (
        <AuthGate allowedRoles={["client", "admin"]}>
            <DashboardShell
                role="client"
                eyebrow="AI Teammates"
                title="Your AI Growth Team"
                description="Generate Meta & Google Ad kits, reply to Instagram DMs & Google Reviews in seconds, ask ORVA Brain about your catalog, and build 1-tap WhatsApp offers."
            >
                <Suspense fallback={<div className="p-8 text-sm text-[var(--mid)]">Loading AI Teammates...</div>}>
                    <AiTeammatesHub />
                </Suspense>
            </DashboardShell>
        </AuthGate>
    );
}
