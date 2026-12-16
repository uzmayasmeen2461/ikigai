import { AuthGate } from "../../../components/AuthGate";
import { DashboardShell } from "../../../components/DashboardShell";
import { BusinessProWorkspace } from "../../../components/business-pro/BusinessProWorkspace";

export const metadata = {
    title: "Business Pro Studio — ORVA",
};

export default function DashboardBusinessProPage() {
    return (
        <AuthGate allowedRoles={["client", "admin"]} requireBusinessPro={true}>
            <DashboardShell
                role="client"
                eyebrow="Business Pro Studio"
                title="Catalog, GST Billing & Customer Follow-Ups"
                description="Manage cost, margin % & GST, create Estimates, Quotations, Proforma & Tax Invoices, track orders/services with WhatsApp alerts, and sync straight to your ORVA studios."
            >
                <BusinessProWorkspace />
            </DashboardShell>
        </AuthGate>
    );
}
