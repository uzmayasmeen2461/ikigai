"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, Camera, Check, Send } from "lucide-react";
import { supabase } from "../../app/lib/supabase";
import { AuthGate } from "../AuthGate";
import { DashboardShell } from "../DashboardShell";
import {
    buildNextSevenDaysIST,
    combineISTDateAnd12HourTime,
    format12HourTimeIST,
    Time12HourPicker,
} from "./ScheduleOnCalendarBox";

const destinations = {
    facebook: { label: "Facebook" },
    instagram: { label: "Instagram" },
};
const primary = "btn-liquid min-h-12 px-6 font-bold";
const field = "form-field w-full rounded-xl";

async function request(path, options = {}) {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw new Error("Sign in again to continue.");
    const response = await fetch(path, {
        ...options,
        headers: { Authorization: `Bearer ${data.session.access_token}`, "Content-Type": "application/json" },
    });
    const result = await response.json();
    if (!response.ok) throw Object.assign(new Error(result.error || "The request failed."), { status: response.status });
    return result;
}

async function readPhoto(file) {
    const url = URL.createObjectURL(file);
    try {
        const image = new Image();
        image.src = url;
        await image.decode();
        const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext("2d", { alpha: false });
        context.fillStyle = "#fff";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL("image/jpeg", 0.8);
    } finally {
        URL.revokeObjectURL(url);
    }
}

export default function QuickPostPage() {
    const weekDays = useMemo(() => buildNextSevenDaysIST(), []);
    const [photo, setPhoto] = useState("");
    const [caption, setCaption] = useState("");
    const [scheduling, setScheduling] = useState(false);
    const [scheduleDay, setScheduleDay] = useState(weekDays[0].iso);
    const [scheduleTime, setScheduleTime] = useState({ hour: 6, minute: "00", period: "PM" });
    const [accounts, setAccounts] = useState(null);
    const [selected, setSelected] = useState([]);
    const [results, setResults] = useState({});
    const [busy, setBusy] = useState("");
    const [error, setError] = useState("");
    const operation = useRef(false);
    const destinationsLocked = Object.keys(results).length > 0;

    useEffect(() => {
        let active = true;
        request("/api/connections").then((data) => {
            if (!active) return;
            const connected = (data.connections || []).filter((item) => item.status === "connected" && Object.hasOwn(destinations, item.channel));
            setAccounts(connected);
            setSelected(connected.map((item) => item.channel));
        }).catch(() => {
            if (active) setError("Could not load connected accounts. Reload the page to try again.");
        });
        return () => { active = false; };
    }, []);

    async function choosePhoto(event) {
        const file = event.target.files?.[0];
        if (!file) return;
        event.target.value = "";
        setError("");
        if (file.size > 25 * 1024 * 1024) {
            setError("Choose a photo under 25 MB.");
            return;
        }
        setBusy("Reading photo…");
        try {
            setPhoto(await readPhoto(file));
        } catch {
            setError("Could not open this photo. Try a JPG or PNG.");
        } finally {
            setBusy("");
        }
    }

    async function publish(date = "") {
        if (operation.current || !selected.length || !photo || destinationsLocked) return;
        const timestamp = date ? new Date(date) : null;
        if (timestamp && (!Number.isFinite(timestamp.getTime()) || timestamp.getTime() <= Date.now())) {
            setError("Choose a date and time in the future.");
            return;
        }
        operation.current = true;
        setError("");
        setBusy(date ? "Scheduling post…" : "Publishing post…");
        try {
            const data = await request("/api/marketing-content/schedule", {
                method: "POST",
                body: JSON.stringify({
                    quickPost: true,
                    name: "Photo post",
                    selectedPlatforms: selected.map((channel) => `${channel}_post`),
                    posts: [{ imageUrl: photo, caption: caption.trim(), scheduledFor: timestamp?.toISOString() }],
                }),
            });
            setResults(Object.fromEntries(selected.map((channel) => {
                const item = data.items?.find((entry) => entry.content_type === `${channel}_post`);
                const ok = item?.status === "published" || (Boolean(date) && item?.status === "scheduled");
                const message = item?.status === "published" ? "Published" : ok ? "Scheduled" :
                    item?.error_message || "Check the posting queue to confirm the status.";
                return [channel, { ok, message }];
            })));
        } catch (failure) {
            setError(failure.status && failure.status < 500 ? failure.message : "Could not confirm the result. Check the posting queue before trying again.");
            if (!failure.status || failure.status >= 500) {
                setResults(Object.fromEntries(selected.map((channel) => [channel, { ok: false, message: "Status unconfirmed" }])));
            }
        } finally {
            setBusy("");
            operation.current = false;
        }
    }

    return (
        <AuthGate allowedRoles="client">
            <DashboardShell role="client" eyebrow="Publish" title="Create a post" description="Pick a photo from your phone, add an optional caption, and publish or schedule to Instagram & Facebook.">
                <section className="dashboard-panel mx-auto grid max-w-5xl gap-5 p-5 sm:p-7">
                    <h2 className="text-xl font-bold text-[var(--ink)]">{photo ? "Choose where to post" : "Add a photo"}</h2>
                    <div className="grid items-start gap-6 md:grid-cols-2">
                        <div className="grid gap-3">
                            {photo && (
                                // Local data URL, shown before anything is uploaded.
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={photo} alt="Post preview" className="aspect-square w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] object-contain shadow-sm motion-safe:animate-[orva-post-in_180ms_ease-out]" />
                            )}
                            {!destinationsLocked && <label className={`${primary} relative cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-blue-800`}>
                                <Camera className="h-5 w-5" /> {photo ? "Change photo" : "Choose photo"}
                                <input type="file" className="sr-only" accept="image/*" disabled={Boolean(busy)} onChange={choosePhoto} />
                            </label>}
                        </div>
                        <div key={photo ? "review" : "upload"} className="grid gap-4 motion-safe:animate-[orva-post-in_180ms_ease-out]">
                            {photo && <>
                                <label className="grid gap-1.5 text-sm font-semibold text-[var(--ink3)]">Caption (optional)<textarea rows={4} className={field} value={caption} onChange={(event) => setCaption(event.target.value)} disabled={Boolean(busy) || destinationsLocked} /></label>
                                <fieldset className="grid gap-2.5" disabled={Boolean(busy) || destinationsLocked}>
                                    <legend className="mb-1 text-sm font-semibold text-[var(--ink3)]">Post to</legend>
                                    {accounts?.map(({ channel, external_account_name }) => (
                                        <label key={channel} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--white)] px-3.5 py-2.5 transition hover:border-[var(--accent)]">
                                            <input type="checkbox" className="h-5 w-5 shrink-0 accent-blue-700" checked={selected.includes(channel)} onChange={(event) => setSelected(event.target.checked ? [...selected, channel] : selected.filter((item) => item !== channel))} />
                                            <span className="min-w-0 break-words"><strong className="text-[var(--ink)]">{destinations[channel].label}</strong>{external_account_name && <span className="block text-sm text-[var(--mid)]">{external_account_name}</span>}</span>
                                        </label>
                                    ))}
                                </fieldset>
                                {!accounts && !error && <p role="status" className="text-sm text-[var(--mid)]">Loading connected accounts…</p>}
                                {accounts?.length === 0 && <Link href="/dashboard/connections" target="_blank" className="font-semibold text-[var(--accent)] underline">Connect Facebook or Instagram (opens a new tab)</Link>}
                                {Object.entries(results).map(([channel, result]) => (
                                    <div key={channel} className={`rounded-2xl border p-3.5 text-sm ${result.ok ? "border-emerald-300 bg-[var(--success-bg)] text-[var(--success)]" : "border-red-300 bg-[var(--danger-bg)] text-[var(--danger)]"}`}>
                                        <p>{result.ok && <Check className="mr-1 inline h-4 w-4" />}<strong>{destinations[channel].label}:</strong> {result.message}</p>
                                    </div>
                                ))}
                                {destinationsLocked && <Link href="/dashboard?view=growth-autopilot" className="min-h-11 font-semibold text-[var(--accent)] underline">View posting queue</Link>}
                                {!destinationsLocked && (scheduling ? <div className="grid gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                                    <label className="grid min-w-0 gap-1.5 text-sm font-semibold text-[var(--ink3)]">
                                        Day (Next 7 Days · IST)
                                        <select className={field} value={scheduleDay} onChange={(event) => setScheduleDay(event.target.value)} disabled={Boolean(busy)}>
                                            {weekDays.map((d) => (
                                                <option key={d.iso} value={d.iso}>{d.label} ({d.dayNum} {d.monthShort})</option>
                                            ))}
                                        </select>
                                    </label>
                                    <div className="grid min-w-0 gap-1.5">
                                        <span className="text-sm font-semibold text-[var(--ink3)]">Time (12-Hour IST)</span>
                                        <Time12HourPicker value={scheduleTime} onChange={setScheduleTime} />
                                    </div>
                                    <p className="text-xs leading-5 text-[var(--mid)]">All times use Indian Standard Time (IST, 12-hour AM/PM). ORVA queues the post for publishing after this time.</p>
                                    <button type="button" className={primary} disabled={Boolean(busy) || !selected.length} onClick={() => publish(combineISTDateAnd12HourTime(scheduleDay, scheduleTime))}>Confirm schedule ({format12HourTimeIST(scheduleTime)})</button>
                                    <button type="button" className="btn-ghost rounded-full" disabled={Boolean(busy)} onClick={() => setScheduling(false)}>Back</button>
                                </div> : <div className="flex flex-wrap gap-3">
                                    <button type="button" className={`${primary} w-full sm:w-auto`} disabled={Boolean(busy) || !selected.length} onClick={() => publish()}><Send className="h-4 w-4" /> Publish now</button>
                                    <button type="button" className="btn-secondary min-h-12 w-full rounded-full sm:w-auto" disabled={Boolean(busy) || !selected.length} onClick={() => setScheduling(true)}><CalendarDays className="h-4 w-4" /> Schedule post</button>
                                </div>)}
                            </>}
                        </div>
                    </div>
                    <p role="status" aria-live="polite" className={busy ? "font-semibold text-[var(--accent)]" : "sr-only"}>{busy}</p>
                    {error && <p role="alert" className="rounded-2xl border border-red-300 bg-[var(--danger-bg)] p-3.5 text-sm font-medium text-[var(--danger)]">{error}</p>}
                </section>
            </DashboardShell>
        </AuthGate>
    );
}
