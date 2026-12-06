"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { CalendarDays, CheckCircle2, Clock3, Loader2 } from "lucide-react";
import { getAuthToken } from "../../app/lib/supabase";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const HOURS_12 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
export const MINUTES_STEP_5 = ["00", "05", "10", "15", "20", "25", "30", "35", "40", "45", "50", "55"];

export const quickTime12Presets = [
    { label: "10:00 AM", time: { hour: 10, minute: "00", period: "AM" } },
    { label: "1:00 PM", time: { hour: 1, minute: "00", period: "PM" } },
    { label: "6:00 PM", time: { hour: 6, minute: "00", period: "PM" } },
    { label: "8:00 PM", time: { hour: 8, minute: "00", period: "PM" } },
];

export function buildNextSevenDaysIST() {
    const days = [];
    const nowIst = new Date(Date.now() + IST_OFFSET_MS);
    const baseYear = nowIst.getUTCFullYear();
    const baseMonth = nowIst.getUTCMonth();
    const baseDay = nowIst.getUTCDate();

    for (let offset = 0; offset < 7; offset += 1) {
        const d = new Date(Date.UTC(baseYear, baseMonth, baseDay + offset));
        const year = d.getUTCFullYear();
        const monthIndex = d.getUTCMonth();
        const dayNum = d.getUTCDate();
        const iso = `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
        const weekday = WEEKDAYS[d.getUTCDay()];
        const monthShort = MONTHS[monthIndex];
        const label = offset === 0 ? "Today" : offset === 1 ? "Tomorrow" : `${weekday} ${dayNum}`;
        days.push({ offset, iso, weekday, monthShort, dayNum, label });
    }
    return days;
}

export function to24Hour(hour12, period) {
    const h = Number(hour12) % 12;
    return period === "PM" ? h + 12 : h;
}

export function combineISTDateAnd12HourTime(dateISO, time12 = { hour: 6, minute: "00", period: "PM" }) {
    if (!dateISO) return "";
    const hour24 = to24Hour(time12.hour || 12, time12.period === "AM" ? "AM" : "PM");
    const hh = String(hour24).padStart(2, "0");
    const mm = String(time12.minute || "00").padStart(2, "0");
    return `${dateISO}T${hh}:${mm}:00.000+05:30`;
}

export function format12HourTimeIST(time12 = { hour: 6, minute: "00", period: "PM" }) {
    return `${time12.hour}:${String(time12.minute || "00").padStart(2, "0")} ${time12.period} IST`;
}

function normalizeISTInput(isoValue) {
    const text = String(isoValue || "").trim();
    if (!text) return "";
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(text)) {
        return `${text.length === 16 ? `${text}:00` : text}.000+05:30`;
    }
    return text;
}

export function istDateISOFromIso(isoValue) {
    const normalized = normalizeISTInput(isoValue);
    const date = normalized ? new Date(normalized) : new Date();
    if (!Number.isFinite(date.getTime())) return buildNextSevenDaysIST()[0].iso;
    const ist = new Date(date.getTime() + IST_OFFSET_MS);
    const y = ist.getUTCFullYear();
    const m = String(ist.getUTCMonth() + 1).padStart(2, "0");
    const d = String(ist.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

export function istISOFromNow(minutesFromNow = 30) {
    const target = new Date(Date.now() + Number(minutesFromNow || 0) * 60000);
    const ist = new Date(target.getTime() + IST_OFFSET_MS);
    const y = ist.getUTCFullYear();
    const m = String(ist.getUTCMonth() + 1).padStart(2, "0");
    const d = String(ist.getUTCDate()).padStart(2, "0");
    const hh = String(ist.getUTCHours()).padStart(2, "0");
    const mm = String(Math.floor(ist.getUTCMinutes() / 5) * 5).padStart(2, "0");
    return `${y}-${m}-${d}T${hh}:${mm}:00.000+05:30`;
}

export function istTime12FromIso(isoValue) {
    const normalized = normalizeISTInput(isoValue);
    if (!normalized) return { hour: 6, minute: "00", period: "PM" };
    const date = new Date(normalized);
    if (!Number.isFinite(date.getTime())) return { hour: 6, minute: "00", period: "PM" };
    const ist = new Date(date.getTime() + IST_OFFSET_MS);
    const hour24 = ist.getUTCHours();
    const rawMin = Math.floor(ist.getUTCMinutes() / 5) * 5;
    return {
        hour: hour24 % 12 || 12,
        minute: String(rawMin).padStart(2, "0"),
        period: hour24 >= 12 ? "PM" : "AM",
    };
}

export function Time12HourPicker({ value, onChange, compact = false }) {
    const current = value || { hour: 6, minute: "00", period: "PM" };
    const isPresetMatch = (preset) =>
        preset.time.hour === current.hour &&
        preset.time.minute === current.minute &&
        preset.time.period === current.period;

    return (
        <div className="space-y-2.5">
            {!compact ? (
                <div className="flex flex-wrap gap-1.5">
                    {quickTime12Presets.map((preset) => (
                        <button
                            key={preset.label}
                            type="button"
                            onClick={() => onChange({ ...preset.time })}
                            className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-bold transition ${
                                isPresetMatch(preset)
                                    ? "bg-[var(--ink)] text-[var(--white)] shadow-sm"
                                    : "border border-[var(--border)] bg-[var(--white)] text-[var(--mid)] hover:text-[var(--ink)]"
                            }`}
                        >
                            {preset.label}
                        </button>
                    ))}
                </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
                <select
                    aria-label="Hour (12-hour IST)"
                    value={current.hour}
                    onChange={(e) => onChange({ ...current, hour: Number(e.target.value) })}
                    className="form-field w-20 py-1.5 text-sm font-bold"
                >
                    {HOURS_12.map((h) => (
                        <option key={h} value={h}>{h}</option>
                    ))}
                </select>
                <span className="font-black text-[var(--mid)]">:</span>
                <select
                    aria-label="Minute (IST)"
                    value={current.minute}
                    onChange={(e) => onChange({ ...current, minute: e.target.value })}
                    className="form-field w-20 py-1.5 text-sm font-bold"
                >
                    {MINUTES_STEP_5.map((m) => (
                        <option key={m} value={m}>{m}</option>
                    ))}
                </select>

                <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--white)] p-0.5">
                    {["AM", "PM"].map((period) => (
                        <button
                            key={period}
                            type="button"
                            onClick={() => onChange({ ...current, period })}
                            className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
                                current.period === period
                                    ? "bg-[var(--accent)] text-white shadow-sm"
                                    : "text-[var(--mid)] hover:text-[var(--ink)]"
                            }`}
                        >
                            {period}
                        </button>
                    ))}
                </div>

                <span className="rounded-full bg-[var(--accent-light)] px-2.5 py-1 text-[11px] font-extrabold text-[var(--accent)]">
                    IST
                </span>
            </div>
        </div>
    );
}

export function DateTime12HourISTPicker({ value, onChange, className = "" }) {
    const days = useMemo(() => buildNextSevenDaysIST(), []);
    const selectedDate = istDateISOFromIso(value);
    const selectedTime = istTime12FromIso(value);
    const hasSelectedInWeek = days.some((d) => d.iso === selectedDate);

    return (
        <div className={`flex flex-wrap items-center gap-2 ${className}`}>
            <select
                aria-label="Schedule Date (IST)"
                value={selectedDate}
                onChange={(e) => onChange(combineISTDateAnd12HourTime(e.target.value, selectedTime))}
                className="form-field w-auto min-w-[155px] py-1.5 text-sm font-bold"
            >
                {!hasSelectedInWeek && selectedDate ? (
                    <option value={selectedDate}>{selectedDate}</option>
                ) : null}
                {days.map((d) => (
                    <option key={d.iso} value={d.iso}>
                        {d.label} ({d.dayNum} {d.monthShort})
                    </option>
                ))}
            </select>
            <Time12HourPicker
                compact
                value={selectedTime}
                onChange={(nextTime) => onChange(combineISTDateAnd12HourTime(selectedDate, nextTime))}
            />
        </div>
    );
}

export function ScheduleOnCalendarBox({
    format = "post",
    title = "",
    caption = "",
    mediaUrl = "",
    slideUrls = [],
    mediaKind = "image",
    productId = null,
    productIds = [],
    price = 0,
    igConnected = false,
    fbConnected = false,
    onScheduled,
    onFeedback,
}) {
    const days = useMemo(() => buildNextSevenDaysIST(), []);
    const [open, setOpen] = useState(false);
    const [selectedDay, setSelectedDay] = useState(days[1]?.iso || days[0].iso);
    const [selectedTime, setSelectedTime] = useState({ hour: 11, minute: "00", period: "AM" });
    const [channels, setChannels] = useState(() => {
        if (igConnected) return ["instagram"];
        if (fbConnected) return ["facebook"];
        return ["instagram"];
    });
    const [saving, setSaving] = useState(false);
    const [scheduledDone, setScheduledDone] = useState(false);
    const submittingRef = useRef(false);

    const toggleChannel = (ch) => {
        setChannels((current) =>
            current.includes(ch) ? current.filter((item) => item !== ch) : [...current, ch]
        );
    };

    const submitSchedule = async () => {
        if (submittingRef.current) return;
        if (!channels.length) {
            onFeedback?.({ type: "error", text: "Choose Instagram, Facebook, or both to schedule." });
            return;
        }
        const scheduledIso = combineISTDateAnd12HourTime(selectedDay, selectedTime);
        if (!scheduledIso || new Date(scheduledIso).getTime() <= Date.now()) {
            onFeedback?.({ type: "error", text: "Choose a future IST time within the next 7 days." });
            return;
        }

        submittingRef.current = true;
        setSaving(true);
        onFeedback?.({ type: "", text: "" });
        try {
            const token = await getAuthToken();
            const response = await fetch("/api/growth-autopilot", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    action: "schedule_custom",
                    format,
                    title,
                    caption,
                    mediaUrl,
                    slideUrls,
                    mediaKind,
                    productId,
                    productIds,
                    price,
                    channels,
                    scheduledFor: scheduledIso,
                }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                onFeedback?.({ type: "error", text: data.error || "Could not schedule on Weekly Calendar." });
                return;
            }
            setScheduledDone(true);
            onFeedback?.({ type: "success", text: data.message || "Scheduled on your 7-day Weekly Calendar!" });
            onScheduled?.(data);
        } finally {
            submittingRef.current = false;
            setSaving(false);
        }
    };

    if (!open) {
        return (
            <button
                type="button"
                onClick={() => setOpen(true)}
                className="btn-secondary w-full rounded-full"
            >
                <CalendarDays className="h-4 w-4 text-[var(--accent)]" />
                Schedule on Weekly Calendar (Next 7 Days · IST)
            </button>
        );
    }

    const dayLabel = days.find((d) => d.iso === selectedDay)?.label || selectedDay;

    return (
        <div className="rounded-2xl border border-blue-200 bg-[var(--surface)] p-4">
            <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
                    <CalendarDays className="h-4 w-4 text-[var(--accent)]" />
                    Schedule for Next 7 Days (IST)
                </p>
                <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="cursor-pointer text-xs font-bold text-[var(--mid)] hover:text-[var(--ink)]"
                >
                    Close
                </button>
            </div>

            {scheduledDone ? (
                <div className="mt-3 rounded-xl border border-emerald-300 bg-[var(--success-bg)] p-3.5 text-sm text-[var(--success)]">
                    <p className="flex items-center gap-2 font-bold">
                        <CheckCircle2 className="h-4 w-4" />
                        Added to your Weekly Calendar!
                    </p>
                    <p className="mt-1 text-xs">
                        ORVA will automatically publish this on {dayLabel} at {format12HourTimeIST(selectedTime)}.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                        <Link href="/dashboard?view=growth-autopilot" className="btn-liquid btn-sm">
                            Open Weekly Calendar
                        </Link>
                        <button
                            type="button"
                            onClick={() => setScheduledDone(false)}
                            className="btn-secondary btn-sm rounded-full"
                        >
                            Schedule Another Time
                        </button>
                    </div>
                </div>
            ) : (
                <>
                    {/* 7-Day Date Pills (IST) */}
                    <div className="mt-3 grid grid-cols-4 gap-1.5 sm:grid-cols-7">
                        {days.map((day) => {
                            const active = selectedDay === day.iso;
                            return (
                                <button
                                    key={day.iso}
                                    type="button"
                                    onClick={() => setSelectedDay(day.iso)}
                                    className={`cursor-pointer rounded-xl border px-2 py-2 text-center transition ${
                                        active
                                            ? "border-[var(--accent)] bg-[var(--accent)] text-white shadow-sm"
                                            : "border-[var(--border)] bg-[var(--white)] text-[var(--ink)] hover:border-blue-300"
                                    }`}
                                >
                                    <span className={`block text-[10px] font-bold uppercase ${active ? "text-white/80" : "text-[var(--muted)]"}`}>
                                        {day.offset === 0 ? "Today" : day.weekday}
                                    </span>
                                    <span className="mt-0.5 block text-sm font-black">{day.dayNum}</span>
                                </button>
                            );
                        })}
                    </div>

                    {/* 12-Hour IST Time Picker */}
                    <div className="mt-3">
                        <p className="mb-1.5 flex items-center gap-1 text-xs font-bold text-[var(--mid)]">
                            <Clock3 className="h-3.5 w-3.5" /> Time (12-hour IST)
                        </p>
                        <Time12HourPicker value={selectedTime} onChange={setSelectedTime} />
                    </div>

                    {/* Channel pills */}
                    <div className="mt-3 flex flex-wrap gap-2">
                        {[
                            { id: "instagram", label: "Instagram" },
                            { id: "facebook", label: "Facebook Page" },
                        ].map((ch) => {
                            const active = channels.includes(ch.id);
                            return (
                                <button
                                    key={ch.id}
                                    type="button"
                                    onClick={() => toggleChannel(ch.id)}
                                    className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                                        active
                                            ? "border-[var(--accent)] bg-[var(--accent-light)] text-[var(--accent)]"
                                            : "border-[var(--border)] bg-[var(--white)] text-[var(--mid)]"
                                    }`}
                                >
                                    {active ? "✓ " : ""}{ch.label}
                                </button>
                            );
                        })}
                    </div>

                    <button
                        type="button"
                        disabled={saving || !channels.length}
                        onClick={submitSchedule}
                        className="btn-liquid mt-4 w-full"
                    >
                        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarDays className="h-4 w-4" />}
                        {saving ? "Scheduling..." : `Schedule for ${dayLabel} at ${format12HourTimeIST(selectedTime)}`}
                    </button>
                </>
            )}
        </div>
    );
}
