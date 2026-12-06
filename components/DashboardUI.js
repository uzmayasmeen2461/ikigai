"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import {
    AlertCircle,
    ArrowRight,
    CheckCircle2,
    ClipboardList,
    Filter,
} from "lucide-react";
import { useToast } from "./ToastProvider";

const statusStyles = {
    pending: "badge-gray",
    needs_admin_assignment: "badge-red",
    assigned: "badge-blue",
    in_progress: "badge-warn",
    submitted_for_review: "badge-purple",
    revision_requested: "badge-warn",
    client_approved: "badge-green",
    auto_approved: "badge-green",
    completed: "badge-green",
};

const statusLabels = {
    pending: "Pending",
    needs_admin_assignment: "Needs admin assignment",
    assigned: "Assigned",
    in_progress: "In progress",
    submitted_for_review: "Submitted for review",
    revision_requested: "Revision requested",
    client_approved: "Client approved",
    auto_approved: "Auto-approved",
    completed: "Completed",
};

const paymentStatusStyles = {
    pending: "badge-warn",
    paid: "badge-green",
    failed: "badge-red",
    refunded: "badge-gray",
};

const paymentStatusLabels = {
    pending: "Payment pending",
    paid: "Paid",
    failed: "Payment failed",
    refunded: "Refunded",
};

export function DashboardPanel({ children, className = "" }) {
    return (
        <div className={`dashboard-panel ${className}`}>
            {children}
        </div>
    );
}

export function DashboardCard({ children, interactive = false, className = "" }) {
    return (
        <div className={`dashboard-card ${interactive ? "dashboard-card-hover" : ""} ${className}`}>
            {children}
        </div>
    );
}

export function SectionHeading({ eyebrow, title, description, action, className = "" }) {
    return (
        <div className={`mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between ${className}`}>
            <div className="min-w-0">
                {eyebrow ? (
                    <p className="dashboard-eyebrow">
                        {eyebrow}
                    </p>
                ) : null}
                <h2 className={`${eyebrow ? "mt-1.5" : "mt-0.5"} text-2xl font-bold tracking-[-0.025em] text-[var(--ink)]`}>
                    {title}
                </h2>
                {description ? (
                    <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--mid)]">
                        {description}
                    </p>
                ) : null}
            </div>
            {action}
        </div>
    );
}

export function StatCard({ label, value, icon: Icon, accent = "bg-blue-500" }) {
    return (
        <DashboardCard className="stat-card group p-5">
            <div className="flex items-center justify-between gap-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--accent-light)] text-[var(--accent)] shadow-sm transition-transform duration-300 group-hover:scale-105">
                    {Icon && <Icon className="h-5 w-5" />}
                </div>
                <span className={`h-2.5 w-2.5 rounded-full ring-4 ring-black/[0.04] ${accent}`} />
            </div>
            <p className="stat-val">
                {value}
            </p>
            <p className="stat-lbl">{label}</p>
        </DashboardCard>
    );
}

export function StatusBadge({ status = "pending", className = "" }) {
    return (
        <span className={`dashboard-badge ${statusStyles[status] || statusStyles.pending} ${className}`}>
            {statusLabels[status] || status}
        </span>
    );
}

export function PaymentStatusBadge({ status = "pending", className = "" }) {
    return (
        <span className={`dashboard-badge ${paymentStatusStyles[status] || paymentStatusStyles.pending} ${className}`}>
            {paymentStatusLabels[status] || status}
        </span>
    );
}

export function SlaBadge({ status = "on_time", className = "" }) {
    const styles = {
        on_time: "badge-green",
        due_soon: "badge-warn",
        overdue: "badge-red",
    };
    const labels = {
        on_time: "On time",
        due_soon: "Due soon",
        overdue: "Overdue",
    };

    return (
        <span className={`dashboard-badge ${styles[status] || styles.on_time} ${className}`}>
            {labels[status] || status}
        </span>
    );
}

export function ServiceBadge({ children, className = "" }) {
    return (
        <span className={`badge badge-blue ${className}`}>
            {children}
        </span>
    );
}

export function FeedbackMessage({ type = "success", children, className = "" }) {
    const toast = useToast();
    const lastMessageRef = useRef("");

    useEffect(() => {
        if (!children) return;
        const text = typeof children === "string" ? children : "";
        if (!text || lastMessageRef.current === `${type}:${text}`) return;
        lastMessageRef.current = `${type}:${text}`;
        const toastType = type === "error" ? "error" : type === "warning" ? "warning" : type === "info" ? "info" : "success";
        toast.show({ type: toastType, text });
    }, [children, toast, type]);

    if (!children) return null;

    const isError = type === "error";
    const isWarning = type === "warning";
    const isInfo = type === "info";

    return (
        <div
            className={`flex gap-3 rounded-xl border p-4 text-sm leading-6 ${
                isError
                    ? "border-[rgba(122,21,21,0.18)] bg-[var(--danger-bg)] text-[var(--danger)]"
                    : isWarning
                        ? "border-[rgba(122,92,14,0.2)] bg-[var(--warn-bg)] text-[var(--warn)]"
                        : isInfo
                            ? "border-[rgba(27,79,216,0.18)] bg-[var(--accent-light)] text-[var(--accent)]"
                    : "border-[rgba(14,122,82,0.2)] bg-[var(--success-bg)] text-[var(--success)]"
            } ${className}`}
        >
            {isError || isWarning ? (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <p>{children}</p>
        </div>
    );
}

export function EmptyState({
    icon: Icon = ClipboardList,
    title,
    description,
    action,
    tone = "default",
    className = "",
}) {
    const toneClass =
        tone === "blue"
            ? "border-[rgba(27,79,216,0.25)] bg-[var(--accent-light)]"
            : "border-[var(--border)] bg-white";

    return (
        <div className={`rounded-xl border border-dashed ${toneClass} p-6 text-center sm:p-10 ${className}`}>
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-light)] text-[var(--accent)]">
                <Icon className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-xl font-bold text-[var(--ink)]">{title}</h3>
            {description && (
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[var(--mid)]">
                    {description}
                </p>
            )}
            {action}
        </div>
    );
}

export function VisualActionCard({
    icon: Icon = ClipboardList,
    title,
    description,
    action,
    href,
    primary = false,
    className = "",
}) {
    const content = (
        <div className={`visual-action-card interactive-tile group flex flex-col justify-between p-5 ${primary ? "visual-action-card-primary" : ""} ${className}`}>
            <div className="flex items-start gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-light)] text-[var(--accent)] shadow-sm transition-transform duration-300 group-hover:scale-105">
                    <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                    <h3 className="text-lg font-bold leading-tight text-[var(--ink)]">{title}</h3>
                    {description ? <p className="mt-1.5 text-sm leading-6 text-[var(--mid)]">{description}</p> : null}
                </div>
            </div>
            <span className={primary ? "btn-liquid mt-5 w-full" : "btn-secondary mt-5 w-full rounded-full"}>
                {action}
                <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
            </span>
        </div>
    );

    if (!href) return content;

    return (
        <Link href={href} className="block h-full">
            {content}
        </Link>
    );
}

export function ErrorState({ title, message, onRetry, className = "" }) {
    return (
        <div className={`rounded-xl border border-[rgba(122,21,21,0.18)] bg-[var(--danger-bg)] p-10 text-center ${className}`}>
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-white text-[var(--danger)]">
                <AlertCircle className="h-7 w-7" />
            </div>
            <h3 className="mt-5 text-xl font-bold text-[var(--ink)]">{title}</h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[var(--danger)]">{message}</p>
            {onRetry && (
                <button type="button" onClick={onRetry} className="btn-secondary mt-6 bg-white">
                    Try again
                </button>
            )}
        </div>
    );
}

export function FilterTabs({ filters, value, onChange }) {
    return (
        <div className="dashboard-filter-tabs rounded-2xl p-1.5 shadow-sm">
            <Filter className="ml-2 mr-1 h-4 w-4 shrink-0 text-[var(--muted)]" />
            {filters.map((filter) => (
                <button
                    key={filter.value}
                    type="button"
                    onClick={() => onChange(filter.value)}
                    className={`cursor-pointer whitespace-nowrap rounded-xl px-3.5 py-2 text-sm font-semibold transition-all duration-200 ${
                        value === filter.value
                            ? "bg-[var(--ink)] text-[var(--white)] shadow-sm"
                            : "text-[var(--mid)] hover:bg-[var(--surface)] hover:text-[var(--ink)]"
                    }`}
                >
                    {filter.label}
                </button>
            ))}
        </div>
    );
}
