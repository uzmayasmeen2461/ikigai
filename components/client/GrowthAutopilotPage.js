"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    CalendarDays,
    Camera,
    Check,
    CheckCircle2,
    Clock3,
    Edit3,
    Film,
    ImagePlus,
    Layers,
    Loader2,
    PauseCircle,
    PlayCircle,
    Plus,
    RefreshCw,
    Rocket,
    Send,
    SlidersHorizontal,
    Smartphone,
    Sparkles,
    Trash2,
    Upload,
    Wand2,
} from "lucide-react";
import { buildInstagramCaption, productName } from "../../app/lib/inventory";
import { formatINR } from "../../app/lib/pricing";
import { formatStableDateTime, stableDateKey } from "../../app/lib/stableDate";
import { getAuthToken } from "../../app/lib/supabase";
import { isAnyVideoFile, uploadVideoFileDirect } from "../../app/lib/uploadMediaClient";
import { AuthGate } from "../AuthGate";
import { DashboardShell } from "../DashboardShell";
import { EmptyState, FeedbackMessage, StatCard } from "../DashboardUI";
import {
    buildNextSevenDaysIST,
    combineISTDateAnd12HourTime,
    format12HourTimeIST,
    istTime12FromIso,
    Time12HourPicker,
} from "./ScheduleOnCalendarBox";

const contentFormats = [
    { id: "post", label: "Photo Post", hint: "Single product or photo", icon: Camera },
    { id: "carousel", label: "Carousel", hint: "2 to 10 swipeable slides", icon: Layers },
    { id: "story", label: "Story", hint: "24h vertical story", icon: Smartphone },
    { id: "reel", label: "Reel", hint: "Short video reel", icon: Film },
];

const formatLabels = {
    post: "Photo Post",
    carousel: "Carousel",
    story: "Story",
    reel: "Reel",
};

function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("Could not read file."));
        reader.readAsDataURL(file);
    });
}

function getNextSafeTimeForToday(weekDays) {
    const candidateTimes = [
        { hour: 11, minute: "00", period: "AM" },
        { hour: 1, minute: "00", period: "PM" },
        { hour: 4, minute: "00", period: "PM" },
        { hour: 6, minute: "00", period: "PM" },
        { hour: 8, minute: "00", period: "PM" },
        { hour: 9, minute: "30", period: "PM" },
    ];
    const nowPlus10m = Date.now() + 10 * 60 * 1000;
    for (const t of candidateTimes) {
        const iso = combineISTDateAnd12HourTime(weekDays[0].iso, t);
        if (new Date(iso).getTime() > nowPlus10m) {
            return { dayIso: weekDays[0].iso, time: t };
        }
    }
    return { dayIso: weekDays[1]?.iso || weekDays[0].iso, time: { hour: 11, minute: "00", period: "AM" } };
}

function buildCampaignAdvisorPlan(products = [], weekDays = [], defaultChannels = ["instagram"]) {
    const withImages = products.filter((p) => p.cleaned_image_url || p.image_url);
    const withReels = products.filter((p) => p.reel_video_url);
    if (!withImages.length && !withReels.length) return [];

    const firstSafe = getNextSafeTimeForToday(weekDays);
    const startOffset = firstSafe.dayIso === weekDays[0].iso ? 0 : 1;
    const channels = defaultChannels.length ? [...defaultChannels] : ["instagram"];
    const canCarousel = withImages.length >= 2;

    const blueprints = [
        {
            dayIndex: Math.min(startOffset, 6),
            time: startOffset === 0 ? firstSafe.time : { hour: 6, minute: "00", period: "PM" },
            format: "post",
            advice: "Strong opener: spotlight your hero product to grab feed attention.",
        },
        {
            dayIndex: Math.min(startOffset + 1, 6),
            time: { hour: 11, minute: "00", period: "AM" },
            format: canCarousel ? "carousel" : "story",
            advice: canCarousel
                ? "Carousels get 2x more saves — let shoppers swipe through multiple items."
                : "Stories keep your brand top-of-mind with quick taps.",
        },
        {
            dayIndex: Math.min(startOffset + 2, 6),
            time: { hour: 1, minute: "00", period: "PM" },
            format: "story",
            advice: "Midday Story keeps your page active and brings quick DM enquiries.",
        },
        {
            dayIndex: Math.min(startOffset + 3, 6),
            time: { hour: 7, minute: "00", period: "PM" },
            format: withReels.length ? "reel" : "post",
            advice: withReels.length
                ? "Evening Reels reach new local buyers outside your existing followers."
                : "Evening Photo Post catches shoppers browsing after work.",
        },
        {
            dayIndex: Math.min(startOffset + 4, 6),
            time: { hour: 12, minute: "00", period: "PM" },
            format: canCarousel ? "carousel" : "post",
            advice: canCarousel
                ? "Weekend showcase Carousel — group your best products in one swipeable post."
                : "Consistent product post builds buyer trust.",
        },
        {
            dayIndex: Math.min(startOffset + 5, 6),
            time: { hour: 6, minute: "00", period: "PM" },
            format: "story",
            advice: "Evening Story reminder encourages direct WhatsApp & Instagram orders.",
        },
    ];

    // Deduplicate days if startOffset pushed two slots onto day 6
    const usedDays = new Set();
    const slots = [];
    blueprints.forEach((bp, idx) => {
        let dayIdx = bp.dayIndex;
        while (usedDays.has(dayIdx) && dayIdx < weekDays.length - 1) dayIdx += 1;
        if (usedDays.has(dayIdx)) return;
        usedDays.add(dayIdx);

        const day = weekDays[dayIdx] || weekDays[0];
        let pickedProducts = [];
        let caption = "";

        if (bp.format === "carousel" && withImages.length >= 2) {
            const count = Math.min(4, withImages.length);
            for (let i = 0; i < count; i += 1) {
                pickedProducts.push(withImages[(idx + i) % withImages.length]);
            }
            // Deduplicate just in case
            pickedProducts = pickedProducts.filter((p, i, arr) => arr.findIndex((x) => x.id === p.id) === i);
            caption = `Swipe through our customer favourites: ${pickedProducts.map((p) => productName(p)).join(", ")} ✨\n\nDM us to order today!`;
        } else if (bp.format === "reel" && withReels.length) {
            const prod = withReels[idx % withReels.length];
            pickedProducts = [prod];
            caption = buildInstagramCaption(prod);
        } else {
            const prod = withImages[idx % withImages.length];
            if (!prod) return;
            pickedProducts = [prod];
            caption = bp.format === "story"
                ? `${productName(prod)} — ${formatINR(prod.price || 0)}. DM to order!`
                : buildInstagramCaption(prod);
        }

        slots.push({
            slotId: `adv-${idx}-${Date.now()}`,
            enabled: true,
            format: bp.format,
            advice: bp.advice,
            dayIso: day.iso,
            time: { ...bp.time },
            channels: [...channels],
            productIds: pickedProducts.map((p) => p.id),
            caption,
        });
    });

    return slots;
}

function groupCalendarItems(rawItems = []) {
    const map = new Map();
    const groups = [];

    rawItems.forEach((item) => {
        const timeBucket = item.scheduled_for ? String(item.scheduled_for).slice(0, 16) : "";
        const key = item.groupId
            ? `grp:${item.groupId}`
            : `auto:${item.format || "post"}:${(item.title || "").trim().toLowerCase()}:${timeBucket}`;

        if (!map.has(key)) {
            const group = {
                key,
                primary: item,
                rows: [item],
            };
            map.set(key, group);
            groups.push(group);
        } else {
            const group = map.get(key);
            // Avoid merging two identical-channel items into one group unless they actually share a groupId
            const sameChannelExists = group.rows.some((r) => r.channel === item.channel);
            if (!sameChannelExists || item.groupId) {
                group.rows.push(item);
            } else {
                const uniqueKey = `${key}:${item.id}`;
                const solo = { key: uniqueKey, primary: item, rows: [item] };
                map.set(uniqueKey, solo);
                groups.push(solo);
            }
        }
    });

    return groups.map((group) => {
        const rows = group.rows;
        const allPublished = rows.every((r) => r.status === "published");
        const anyPublished = rows.some((r) => r.status === "published");
        const anyFailed = rows.some((r) => r.status === "failed");
        const pendingRows = rows.filter((r) => r.status !== "published");
        const primary = pendingRows[0] || rows[0];
        const latestPublishedAt = rows
            .filter((r) => r.status === "published")
            .map((r) => r.published_at || r.scheduled_for)
            .sort()
            .pop();

        return {
            key: group.key,
            primary,
            rows,
            pendingRows,
            allPublished,
            anyPublished,
            anyFailed,
            latestPublishedAt,
            allIds: rows.map((r) => r.id),
            pendingIds: pendingRows.map((r) => r.id),
        };
    });
}

function formatRelativeTimeHint(iso, nowMs) {
    const ts = new Date(iso || "").getTime();
    if (!Number.isFinite(ts)) return "";
    const diffMs = ts - nowMs;
    if (diffMs <= 0) {
        const overdueMins = Math.max(1, Math.round(Math.abs(diffMs) / 60000));
        if (overdueMins < 60) return `Due ${overdueMins}m ago · In posting pipeline`;
        const overdueHrs = Math.round(overdueMins / 60);
        return `Due ${overdueHrs}h ago · In posting pipeline`;
    }
    const mins = Math.max(1, Math.round(diffMs / 60000));
    if (mins < 60) return `Posts in ${mins} min${mins === 1 ? "" : "s"}`;
    const hrs = Math.round(mins / 60);
    if (hrs < 24) return `Posts in ${hrs} hr${hrs === 1 ? "" : "s"}`;
    const days = Math.round(hrs / 24);
    return `Posts in ${days} day${days === 1 ? "" : "s"}`;
}

export function GrowthAutopilotPage() {
    const weekDays = useMemo(() => buildNextSevenDaysIST(), []);
    const [loading, setLoading] = useState(true);
    const [products, setProducts] = useState([]);
    const [connections, setConnections] = useState([]);
    const [items, setItems] = useState([]);
    const [automationPaused, setAutomationPaused] = useState(false);

    // Planner Mode: "advisor" (Campaign Advisor) vs "manual" (Pick everything yourself)
    const [plannerMode, setPlannerMode] = useState("advisor");
    const [plannerOpen, setPlannerOpen] = useState(false);
    const plannerInitRef = useRef(false);

    // Schedule List filters
    const [selectedDateView, setSelectedDateView] = useState("all");
    const [statusFilter, setStatusFilter] = useState("all"); // "all" | "upcoming" | "published"

    // Campaign Advisor editable state
    const [advisorSlots, setAdvisorSlots] = useState([]);
    const [advisorInitialized, setAdvisorInitialized] = useState(false);
    const [editingSlotId, setEditingSlotId] = useState("");
    const [startingCampaign, setStartingCampaign] = useState(false);

    // Manual Composer state (12-hour IST)
    const [format, setFormat] = useState("post");
    const [selectedProducts, setSelectedProducts] = useState([]);
    const [uploadedSlides, setUploadedSlides] = useState([]);
    const [scheduleDay, setScheduleDay] = useState(weekDays[0].iso);
    const [scheduleTime, setScheduleTime] = useState({ hour: 6, minute: "00", period: "PM" });
    const [selectedChannels, setSelectedChannels] = useState(["instagram"]);
    const [channelsInitialized, setChannelsInitialized] = useState(false);
    const [caption, setCaption] = useState("");
    const [scheduling, setScheduling] = useState(false);
    const [uploadingVideo, setUploadingVideo] = useState(false);

    // Guard refs against double submits
    const submitLockRef = useRef(false);
    const campaignLockRef = useRef(false);
    const autoPublishLockRef = useRef(false);
    const autoPublishLastRunRef = useRef(0);

    // Live clock & auto-publisher state
    const [nowMs, setNowMs] = useState(() => Date.now());
    const [autoPublishing, setAutoPublishing] = useState(false);

    // Item-level actions
    const [busyAction, setBusyAction] = useState("");
    const [rescheduleKey, setRescheduleKey] = useState("");
    const [rescheduleDay, setRescheduleDay] = useState(weekDays[1]?.iso || weekDays[0].iso);
    const [rescheduleTime, setRescheduleTime] = useState({ hour: 11, minute: "00", period: "AM" });
    const [message, setMessage] = useState({ type: "", text: "" });

    const loadCalendar = useCallback(async () => {
        setLoading(true);
        try {
            const token = await getAuthToken();
            const response = await fetch("/api/growth-autopilot", {
                headers: { Authorization: `Bearer ${token}` },
                cache: "no-store",
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                setMessage({ type: "error", text: data.error || "Could not load Weekly Calendar." });
                return;
            }
            const loadedProducts = data.products || [];
            const loadedConns = data.connections || [];
            const loadedItems = data.items || [];
            setProducts(loadedProducts);
            setConnections(loadedConns);
            setItems(loadedItems);
            setAutomationPaused(Boolean(data.automationPaused));
            if (!plannerInitRef.current) {
                plannerInitRef.current = true;
                const hasScheduled = loadedItems.some((item) => item.status !== "published");
                setPlannerOpen(!hasScheduled);
            }

            const hasIg = loadedConns.some((c) => c.channel === "instagram" && c.status === "connected");
            const hasFb = loadedConns.some((c) => c.channel === "facebook" && c.status === "connected");
            // Default to ONLY 1 connected channel (prefer Instagram) so users never get surprised by duplicate dual-channel entries unless they explicitly pick both
            const smartDefault = hasIg ? ["instagram"] : hasFb ? ["facebook"] : ["instagram"];

            setChannelsInitialized((alreadyInit) => {
                if (!alreadyInit) {
                    setSelectedChannels(smartDefault);
                }
                return true;
            });

            setAdvisorInitialized((alreadyInit) => {
                if (!alreadyInit && loadedProducts.length > 0) {
                    setAdvisorSlots(buildCampaignAdvisorPlan(loadedProducts, weekDays, smartDefault));
                    return true;
                }
                return alreadyInit;
            });
        } finally {
            setLoading(false);
        }
    }, [weekDays]);

    useEffect(() => {
        queueMicrotask(loadCalendar);
    }, [loadCalendar]);

    useEffect(() => {
        if (typeof window === "undefined") return;
        const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
        return () => window.clearInterval(timer);
    }, []);

    useEffect(() => {
        if (typeof window === "undefined") return;
        const params = new URLSearchParams(window.location.search);
        if (params.get("created") === "1") {
            const count = Number(params.get("count") || 0);
            setPlannerOpen(false);
            setSelectedDateView("all");
            setStatusFilter("all");
            setMessage({
                type: "success",
                text: count > 0
                    ? `Campaign scheduled! All ${count} marketing item${count === 1 ? "" : "s"} are live in your schedule below.`
                    : "Your marketing campaign is scheduled and live in your calendar below!",
            });
        }
    }, []);

    const igConnected = connections.some((c) => c.channel === "instagram" && c.status === "connected");
    const fbConnected = connections.some((c) => c.channel === "facebook" && c.status === "connected");

    const productsById = useMemo(() => {
        const map = new Map();
        products.forEach((p) => map.set(p.id, p));
        return map;
    }, [products]);

    const groupedCards = useMemo(() => groupCalendarItems(items), [items]);

    // Classify cleanly into 3 distinct stages:
    // 1. IN PIPELINE (due now / currently publishing / needs retry)
    // 2. SCHEDULED UPCOMING (future IST time)
    // 3. ALREADY POSTED (published)
    const isCardInPipeline = useCallback((card) => {
        if (card.allPublished) return false;
        if (card.anyFailed) return true;
        if (card.pendingRows.some((r) => r.status === "approved")) return true;
        const ts = new Date(card.primary?.scheduled_for || "").getTime();
        return Number.isFinite(ts) && ts <= nowMs;
    }, [nowMs]);

    const pipelineCards = useMemo(
        () => groupedCards.filter((g) => isCardInPipeline(g)),
        [groupedCards, isCardInPipeline]
    );

    const scheduledUpcomingCards = useMemo(
        () => groupedCards.filter((g) => !g.allPublished && !isCardInPipeline(g)),
        [groupedCards, isCardInPipeline]
    );

    const upcomingCards = useMemo(
        () => groupedCards.filter((g) => !g.allPublished),
        [groupedCards]
    );

    const publishedCards = useMemo(
        () => groupedCards
            .filter((g) => g.allPublished)
            .sort((a, b) => new Date(b.latestPublishedAt || 0).getTime() - new Date(a.latestPublishedAt || 0).getTime()),
        [groupedCards]
    );

    // Count items ready to auto-publish or finish processing right now (due scheduled + active/stuck approved containers)
    const pipelineActionableCount = useMemo(
        () => items.filter((item) => {
            if (item.automation_paused) return false;
            if (item.status === "approved") return true;
            if (item.status !== "scheduled") return false;
            const ts = new Date(item.scheduled_for || "").getTime();
            return Number.isFinite(ts) && ts <= nowMs;
        }).length,
        [items, nowMs]
    );

    // Automatically trigger & finalize pipeline items while Calendar is open (20s loop while active; 5-min GitHub Actions cron handles background 24/7)
    useEffect(() => {
        if (loading || automationPaused || pipelineActionableCount <= 0) return undefined;

        const runPipelineTick = async () => {
            if (autoPublishLockRef.current) return;
            if (Date.now() - autoPublishLastRunRef.current < 18000) return;

            autoPublishLockRef.current = true;
            autoPublishLastRunRef.current = Date.now();
            setAutoPublishing(true);

            try {
                const token = await getAuthToken();
                const response = await fetch("/api/growth-autopilot", {
                    method: "POST",
                    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                    body: JSON.stringify({ action: "publish_due" }),
                });
                const data = await response.json().catch(() => ({}));
                if (response.ok) {
                    if (data.publishedCount > 0 && !data.failedCount) {
                        setMessage({ type: "success", text: data.message });
                    } else if (data.failedCount > 0) {
                        setMessage({ type: "warning", text: data.message });
                    } else if (data.processingCount > 0) {
                        setMessage({ type: "info", text: data.message });
                    }
                    await loadCalendar();
                }
            } catch {
                // Silent retry on next cycle
            } finally {
                autoPublishLockRef.current = false;
                setAutoPublishing(false);
            }
        };

        runPipelineTick();
        const intervalId = window.setInterval(runPipelineTick, 20000);
        return () => window.clearInterval(intervalId);
    }, [loading, automationPaused, pipelineActionableCount, loadCalendar]);

    const dayCounts = useMemo(() => {
        const counts = {};
        weekDays.forEach((d) => { counts[d.iso] = 0; });
        upcomingCards.forEach((card) => {
            const key = stableDateKey(card.primary.scheduled_for);
            if (key in counts) counts[key] += 1;
        });
        return counts;
    }, [upcomingCards, weekDays]);

    const filteredPipeline = useMemo(() => {
        if (selectedDateView === "all") return pipelineCards;
        return pipelineCards.filter((card) => stableDateKey(card.primary.scheduled_for) === selectedDateView);
    }, [pipelineCards, selectedDateView]);

    const filteredScheduled = useMemo(() => {
        if (selectedDateView === "all") return scheduledUpcomingCards;
        return scheduledUpcomingCards.filter((card) => stableDateKey(card.primary.scheduled_for) === selectedDateView);
    }, [scheduledUpcomingCards, selectedDateView]);

    const filteredPublished = useMemo(() => {
        if (selectedDateView === "all") return publishedCards;
        return publishedCards.filter((card) =>
            stableDateKey(card.latestPublishedAt || card.primary.scheduled_for) === selectedDateView
        );
    }, [publishedCards, selectedDateView]);

    const stats = useMemo(() => {
        const pipelineCount = pipelineCards.length;
        const scheduledCount = scheduledUpcomingCards.length;
        const publishedCount = publishedCards.length;
        const uniqueUpcomingDays = new Set(
            upcomingCards.map((card) => stableDateKey(card.primary.scheduled_for)).filter(Boolean)
        );
        const daysPlanned = uniqueUpcomingDays.size;
        return { pipelineCount, scheduledCount, publishedCount, daysPlanned };
    }, [pipelineCards.length, scheduledUpcomingCards.length, upcomingCards, publishedCards.length]);

    // --- Campaign Advisor helpers ---
    const regenerateAdvisor = () => {
        const defaultCh = selectedChannels.length ? selectedChannels : ["instagram"];
        setAdvisorSlots(buildCampaignAdvisorPlan(products, weekDays, defaultCh));
        setEditingSlotId("");
        setMessage({ type: "info", text: "Fresh 7-day campaign suggestions ready! Edit any slot below and click Start Campaign when ready." });
    };

    const updateAdvisorSlot = (slotId, patch) => {
        setAdvisorSlots((current) =>
            current.map((slot) => (slot.slotId === slotId ? { ...slot, ...patch } : slot))
        );
    };

    const toggleAdvisorSlotProduct = (slot, product) => {
        if (slot.format === "carousel") {
            const exists = slot.productIds.includes(product.id);
            const nextIds = exists
                ? slot.productIds.filter((id) => id !== product.id)
                : slot.productIds.length < 10
                    ? [...slot.productIds, product.id]
                    : slot.productIds;
            const nextNames = nextIds.map((id) => productName(productsById.get(id) || {})).filter(Boolean);
            updateAdvisorSlot(slot.slotId, {
                productIds: nextIds,
                caption: nextNames.length
                    ? `Swipe through our picks: ${nextNames.slice(0, 4).join(", ")} ✨\n\nDM to order!`
                    : slot.caption,
            });
            return;
        }
        updateAdvisorSlot(slot.slotId, {
            productIds: [product.id],
            caption: slot.format === "story"
                ? `${productName(product)} — ${formatINR(product.price || 0)}. DM to order!`
                : buildInstagramCaption(product),
        });
    };

    const addCustomAdvisorSlot = () => {
        const firstImgProd = products.find((p) => p.cleaned_image_url || p.image_url);
        const day = weekDays[Math.min(advisorSlots.length, weekDays.length - 1)] || weekDays[0];
        const newId = `adv-custom-${Date.now()}`;
        const newSlot = {
            slotId: newId,
            enabled: true,
            format: "post",
            advice: "Custom slot added by you — pick any format, product, day & 12-hour IST time.",
            dayIso: day.iso,
            time: { hour: 6, minute: "00", period: "PM" },
            channels: selectedChannels.length ? [...selectedChannels] : ["instagram"],
            productIds: firstImgProd ? [firstImgProd.id] : [],
            caption: firstImgProd ? buildInstagramCaption(firstImgProd) : "",
        };
        setAdvisorSlots((current) => [...current, newSlot]);
        setEditingSlotId(newId);
    };

    const applyChannelsToAllAdvisorSlots = (ch) => {
        setAdvisorSlots((current) =>
            current.map((slot) => {
                const has = slot.channels.includes(ch);
                const next = has ? slot.channels.filter((x) => x !== ch) : [...slot.channels, ch];
                return { ...slot, channels: next.length ? next : [ch] };
            })
        );
    };

    const handleStartAdvisorCampaign = async () => {
        if (campaignLockRef.current) return;
        setMessage({ type: "", text: "" });
        const activeSlots = advisorSlots.filter((s) => s.enabled);
        if (!activeSlots.length) {
            setMessage({ type: "error", text: "Enable at least 1 post in the Campaign Advisor before starting." });
            return;
        }

        const payloadSlots = [];
        for (let idx = 0; idx < activeSlots.length; idx += 1) {
            const slot = activeSlots[idx];
            const scheduledIso = combineISTDateAnd12HourTime(slot.dayIso, slot.time);
            if (!scheduledIso || new Date(scheduledIso).getTime() <= Date.now()) {
                setMessage({
                    type: "error",
                    text: `Slot ${idx + 1} has a time in the past. Please choose a future 12-hour IST time.`,
                });
                setEditingSlotId(slot.slotId);
                return;
            }
            if (!slot.channels.length) {
                setMessage({ type: "error", text: `Slot ${idx + 1}: choose Instagram, Facebook Page, or both.` });
                setEditingSlotId(slot.slotId);
                return;
            }

            const slotProducts = slot.productIds.map((id) => productsById.get(id)).filter(Boolean);
            const imgUrls = slotProducts.map((p) => p.cleaned_image_url || p.image_url).filter(Boolean);

            if (slot.format === "carousel" && imgUrls.length < 2) {
                setMessage({ type: "error", text: `Slot ${idx + 1} is a Carousel — please pick at least 2 products or switch its format to Photo Post.` });
                setEditingSlotId(slot.slotId);
                return;
            }
            if (slot.format === "reel" && !slotProducts[0]?.reel_video_url) {
                setMessage({ type: "error", text: `Slot ${idx + 1} is a Reel — pick a product with a reel video or change its format.` });
                setEditingSlotId(slot.slotId);
                return;
            }
            if (slot.format !== "reel" && !imgUrls.length) {
                setMessage({ type: "error", text: `Slot ${idx + 1}: select at least 1 product.` });
                setEditingSlotId(slot.slotId);
                return;
            }

            const title = slot.format === "carousel"
                ? `${productName(slotProducts[0])} + ${imgUrls.length - 1} more`
                : productName(slotProducts[0] || {});

            payloadSlots.push({
                format: slot.format,
                title,
                caption: slot.caption.trim(),
                mediaUrl: slot.format === "reel" ? slotProducts[0].reel_video_url : imgUrls[0],
                slideUrls: slot.format === "carousel" ? imgUrls : [],
                mediaKind: slot.format === "reel" ? "video" : "image",
                productId: slotProducts[0]?.id || null,
                productIds: slotProducts.map((p) => p.id),
                price: Number(slotProducts[0]?.price || 0),
                channels: slot.channels,
                scheduledFor: scheduledIso,
                advisorNote: slot.advice,
            });
        }

        campaignLockRef.current = true;
        setStartingCampaign(true);
        try {
            const token = await getAuthToken();
            const response = await fetch("/api/growth-autopilot", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({ action: "schedule_campaign", slots: payloadSlots }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                setMessage({ type: "error", text: data.error || "Could not start campaign." });
                return;
            }
            setEditingSlotId("");
            setSelectedDateView("all");
            setStatusFilter("upcoming");
            setMessage({ type: "success", text: data.message || "Campaign started on your 7-day calendar!" });
            await loadCalendar();
        } finally {
            campaignLockRef.current = false;
            setStartingCampaign(false);
        }
    };

    // --- Manual Composer helpers ---
    const handleSelectFormat = (nextFormat) => {
        setFormat(nextFormat);
        setSelectedProducts([]);
        setUploadedSlides([]);
        setCaption("");
        setMessage({ type: "", text: "" });
    };

    const toggleProductSelection = (product) => {
        setMessage({ type: "", text: "" });
        if (format === "carousel") {
            setSelectedProducts((current) => {
                const exists = current.some((p) => p.id === product.id);
                const next = exists
                    ? current.filter((p) => p.id !== product.id)
                    : current.length < 10
                        ? [...current, product]
                        : current;
                if (next.length && !caption.trim()) {
                    setCaption(`Swipe through our top picks: ${next.slice(0, 4).map((p) => productName(p)).join(", ")} ✨\n\nDM to order!`);
                }
                return next;
            });
            return;
        }

        // Single selection for Photo Post, Story, or Reel (tapping the selected one deselects it)
        setSelectedProducts((current) => {
            if (current.length === 1 && current[0].id === product.id) {
                return [];
            }
            return [product];
        });
        setUploadedSlides([]);
        setCaption(buildInstagramCaption(product));
    };

    const handleUploadMedia = async (event) => {
        const files = Array.from(event.target.files || []);
        event.target.value = "";
        if (!files.length) return;
        setMessage({ type: "", text: "" });

        if (format === "reel" || (format === "story" && isAnyVideoFile(files[0]))) {
            const videoFile = files[0];
            setUploadingVideo(true);
            try {
                const token = await getAuthToken();
                const data = await uploadVideoFileDirect(videoFile, { label: `calendar-${format}`, token });
                setUploadedSlides([{ url: data.url, name: videoFile.name.replace(/\.[^.]+$/, ""), kind: "video" }]);
                setSelectedProducts([]);
                setMessage({ type: "success", text: "Video uploaded and ready to schedule!" });
            } catch (err) {
                setMessage({ type: "error", text: err?.message || "Could not upload video." });
            } finally {
                setUploadingVideo(false);
            }
            return;
        }

        const imageFiles = files.filter((f) => f.type.startsWith("image/"));
        if (!imageFiles.length) return;
        const added = await Promise.all(
            imageFiles.slice(0, format === "carousel" ? 10 : 1).map(async (f) => ({
                url: await readFileAsDataUrl(f),
                name: f.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "),
                kind: "image",
            }))
        );
        if (format === "carousel") {
            setUploadedSlides((c) => [...c, ...added].slice(0, 10));
        } else {
            setUploadedSlides(added.slice(0, 1));
            setSelectedProducts([]);
        }
    };

    const toggleChannel = (ch) => {
        setSelectedChannels((current) =>
            current.includes(ch) ? current.filter((item) => item !== ch) : [...current, ch]
        );
    };

    const handleScheduleSubmit = async () => {
        if (submitLockRef.current) return;
        setMessage({ type: "", text: "" });
        if (!selectedChannels.length) {
            setMessage({ type: "error", text: "Select Instagram, Facebook Page, or both." });
            return;
        }

        const scheduledIso = combineISTDateAnd12HourTime(scheduleDay, scheduleTime);
        if (!scheduledIso || new Date(scheduledIso).getTime() <= Date.now()) {
            setMessage({ type: "error", text: "Choose a future IST time within the next 7 days." });
            return;
        }

        const productImages = selectedProducts
            .map((p) => p.cleaned_image_url || p.image_url)
            .filter(Boolean);
        const uploadedUrls = uploadedSlides.map((s) => s.url).filter(Boolean);
        const allSlideUrls = [...productImages, ...uploadedUrls].slice(0, 10);

        let mediaUrl = "";
        let mediaKind = "image";
        let title = "";

        if (format === "carousel") {
            if (allSlideUrls.length < 2) {
                setMessage({ type: "error", text: "Pick at least 2 products or photos to schedule a Carousel." });
                return;
            }
            mediaUrl = allSlideUrls[0];
            title = selectedProducts.length
                ? `${productName(selectedProducts[0])} + ${allSlideUrls.length - 1} more`
                : `Carousel (${allSlideUrls.length} slides)`;
        } else if (format === "reel") {
            const productVideo = selectedProducts[0]?.reel_video_url || "";
            const uploadedVideo = uploadedSlides[0]?.url || "";
            mediaUrl = uploadedVideo || productVideo;
            mediaKind = "video";
            if (!mediaUrl) {
                setMessage({ type: "error", text: "Upload a reel video or pick a product that has a reel video (or create one in Reel Studio first!)." });
                return;
            }
            title = selectedProducts[0] ? productName(selectedProducts[0]) : (uploadedSlides[0]?.name || "Scheduled Reel");
        } else {
            mediaUrl = uploadedUrls[0] || productImages[0] || "";
            mediaKind = uploadedSlides[0]?.kind === "video" ? "video" : "image";
            if (!mediaUrl) {
                setMessage({ type: "error", text: `Pick a product or upload a photo to schedule this ${formatLabels[format]}.` });
                return;
            }
            title = selectedProducts[0] ? productName(selectedProducts[0]) : (uploadedSlides[0]?.name || `Scheduled ${formatLabels[format]}`);
        }

        submitLockRef.current = true;
        setScheduling(true);
        try {
            const token = await getAuthToken();
            const response = await fetch("/api/growth-autopilot", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    action: "schedule_custom",
                    format,
                    title,
                    caption: caption.trim(),
                    mediaUrl,
                    slideUrls: format === "carousel" ? allSlideUrls : [],
                    mediaKind,
                    productId: selectedProducts[0]?.id || null,
                    productIds: selectedProducts.map((p) => p.id),
                    price: Number(selectedProducts[0]?.price || 0),
                    channels: selectedChannels,
                    scheduledFor: scheduledIso,
                }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                setMessage({ type: "error", text: data.error || "Could not schedule post." });
                return;
            }
            setSelectedProducts([]);
            setUploadedSlides([]);
            setCaption("");
            setSelectedDateView("all");
            setStatusFilter("upcoming");
            setMessage({ type: "success", text: data.message || "Scheduled on your Weekly Calendar!" });
            await loadCalendar();
        } finally {
            submitLockRef.current = false;
            setScheduling(false);
        }
    };

    const runCalendarAction = async (payload, key) => {
        setBusyAction(key);
        setMessage({ type: "", text: "" });
        try {
            const token = await getAuthToken();
            const response = await fetch("/api/growth-autopilot", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify(payload),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                setMessage({ type: "error", text: data.error || "Could not update calendar." });
                return;
            }
            setMessage({
                type: data.failedCount > 0 ? "warning" : "success",
                text: data.message || "Updated!",
            });
            setRescheduleKey("");
            await loadCalendar();
        } finally {
            setBusyAction("");
        }
    };

    const selectableProducts = useMemo(() => {
        if (format === "reel") {
            return products.filter((p) => p.reel_video_url);
        }
        return products.filter((p) => p.cleaned_image_url || p.image_url);
    }, [format, products]);

    const selectedDayLabel = weekDays.find((d) => d.iso === scheduleDay)?.label || "Selected Day";
    const enabledAdvisorCount = advisorSlots.filter((s) => s.enabled).length;

    const renderScheduleCard = (card, stage = "scheduled") => {
        const isPublishedSection = stage === "published";
        const isPipelineSection = stage === "pipeline";
        const item = card.primary;
        const fmt = item.format || "post";
        const isEditingTime = rescheduleKey === card.key;
        const failedRows = card.rows.filter((r) => r.status === "failed");
        const isInFlight = !isPublishedSection && (
            card.pendingRows.some((r) => r.status === "approved") ||
            (isPipelineSection && !card.anyFailed && (autoPublishing || busyAction === "publish-due" || busyAction === `publish:${card.key}`))
        );
        const timeHint = !isPublishedSection ? formatRelativeTimeHint(item.scheduled_for, nowMs) : "";

        return (
            <article
                key={card.key}
                className={`interactive-tile flex w-full min-w-0 flex-col gap-3 overflow-hidden rounded-2xl border p-3.5 transition sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:p-4 ${
                    isPublishedSection
                        ? "border-emerald-300 border-l-4 border-l-emerald-500 bg-emerald-50/45"
                        : card.anyFailed
                            ? "border-red-300 border-l-4 border-l-red-500 bg-red-50/30"
                            : isPipelineSection
                                ? "border-amber-300 border-l-4 border-l-amber-500 bg-amber-50/45"
                                : "border-blue-200/80 border-l-4 border-l-[var(--accent)] bg-[var(--white)]"
                }`}
            >
                <div className="flex min-w-0 flex-1 items-start gap-3 sm:gap-3.5">
                    <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
                        {item.mediaUrl && item.mediaKind !== "video" ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={item.mediaUrl} alt={item.title} className="h-full w-full object-contain p-0.5" />
                        ) : item.mediaKind === "video" && item.mediaUrl ? (
                            <>
                                <video
                                    src={item.mediaUrl}
                                    muted
                                    playsInline
                                    preload="metadata"
                                    className="h-full w-full object-cover"
                                />
                                <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1 py-0.5 text-[9px] font-extrabold uppercase text-white">
                                    Reel
                                </span>
                            </>
                        ) : item.mediaKind === "video" ? (
                            <Film className="h-6 w-6 text-[var(--accent)]" />
                        ) : (
                            <ImagePlus className="h-6 w-6 text-[var(--muted)]" />
                        )}
                    </div>

                    <div className="min-w-0 flex-1">
                        {/* Primary status + format + platform badges */}
                        <div className="flex flex-wrap items-center gap-1.5">
                            {isPublishedSection ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow-sm">
                                    <CheckCircle2 className="h-3 w-3" />
                                    ALREADY POSTED
                                </span>
                            ) : card.anyFailed ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow-sm">
                                    FAILED · NEEDS RETRY
                                </span>
                            ) : isInFlight ? (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-600 px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow-sm">
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                    {card.pendingRows.some((r) => r.isProcessingContainer)
                                        ? "IN PIPELINE · PROCESSING ON INSTAGRAM"
                                        : "IN PIPELINE · PUBLISHING NOW"}
                                </span>
                            ) : isPipelineSection ? (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500 px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow-sm">
                                    <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
                                    IN PIPELINE · DUE NOW
                                </span>
                            ) : (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)] px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow-sm">
                                    <Clock3 className="h-3 w-3" />
                                    PENDING · SCHEDULED
                                </span>
                            )}

                            <span className="dashboard-badge badge-blue">
                                {formatLabels[fmt] || "Post"}
                                {fmt === "carousel" && item.slideUrls?.length ? ` (${item.slideUrls.length} slides)` : ""}
                            </span>

                            {/* Per-platform pills (shows both cleanly if dual-channel, never duplicates the card!) */}
                            {card.rows.map((row) => {
                                const chName = row.channel === "facebook_page" ? "Facebook Page" : "Instagram";
                                const isRowPublished = row.status === "published";
                                const isRowFailed = row.status === "failed";
                                const isRowProcessing = row.status === "approved" && row.isProcessingContainer;
                                const isRowPublishing = row.status === "approved" && !row.isProcessingContainer;
                                return (
                                    <span
                                        key={row.id}
                                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                                            isRowPublished
                                                ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                                                : isRowFailed
                                                    ? "border-red-300 bg-red-50 text-red-700"
                                                    : isPipelineSection
                                                        ? "border-amber-300 bg-amber-50 text-amber-900"
                                                        : "border-purple-200 bg-purple-50 text-purple-800"
                                        }`}
                                    >
                                        {chName}
                                        <span className="opacity-85">
                                            · {isRowPublished
                                                ? "Posted ✓"
                                                : isRowFailed
                                                    ? "Failed"
                                                    : isRowProcessing
                                                        ? "Processing Reel..."
                                                        : isRowPublishing
                                                            ? "In Pipeline..."
                                                            : isPipelineSection
                                                                ? "In Pipeline"
                                                                : "Pending"}
                                        </span>
                                    </span>
                                );
                            })}
                        </div>

                        <h3 className="mt-1.5 truncate text-base font-bold text-[var(--ink)]">{item.title}</h3>
                        {item.caption ? (
                            <p className="mt-0.5 line-clamp-2 text-xs text-[var(--mid)]">{item.caption}</p>
                        ) : null}

                        {/* Highlighted clear date & 12-hour IST time banner */}
                        <div className={`mt-1.5 inline-flex flex-wrap items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold ${
                            isPublishedSection
                                ? "bg-emerald-100/90 text-emerald-900"
                                : card.anyFailed
                                    ? "bg-red-100/80 text-red-900"
                                    : isPipelineSection
                                        ? "bg-amber-100/90 text-amber-950"
                                        : "bg-blue-50 text-blue-900"
                        }`}>
                            {isPublishedSection ? (
                                <>
                                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                    Posted on {formatStableDateTime(card.latestPublishedAt || item.scheduled_for)}
                                </>
                            ) : (
                                <>
                                    <CalendarDays className={`h-3.5 w-3.5 ${card.anyFailed ? "text-red-600" : isPipelineSection ? "text-amber-600" : "text-[var(--accent)]"}`} />
                                    <span>Scheduled for {formatStableDateTime(item.scheduled_for)}</span>
                                    {timeHint ? <span className="opacity-75">· {timeHint}</span> : null}
                                </>
                            )}
                        </div>

                        {failedRows.length > 0 ? (
                            <p className="mt-1.5 text-xs font-semibold text-[var(--danger)]">
                                {failedRows.map((r) => `${r.channel === "facebook_page" ? "Facebook" : "Instagram"}: ${r.error_message || "Failed to publish"}`).join(" · ")}
                            </p>
                        ) : null}

                        {/* Inline 12-hour IST Rescheduler */}
                        {isEditingTime ? (
                            <div className="mt-3 space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
                                <div className="flex flex-wrap items-center gap-2">
                                    <input
                                        type="date"
                                        className="form-field w-auto py-1.5 text-xs font-bold"
                                        min={weekDays[0]?.iso}
                                        value={rescheduleDay}
                                        onChange={(e) => setRescheduleDay(e.target.value)}
                                    />
                                    <Time12HourPicker value={rescheduleTime} onChange={setRescheduleTime} compact />
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    <button
                                        type="button"
                                        disabled={busyAction === `reschedule:${card.key}`}
                                        onClick={() =>
                                            runCalendarAction(
                                                {
                                                    action: "reschedule",
                                                    itemIds: card.pendingIds,
                                                    scheduledFor: combineISTDateAnd12HourTime(rescheduleDay, rescheduleTime),
                                                },
                                                `reschedule:${card.key}`
                                            )
                                        }
                                        className="btn-liquid btn-sm"
                                    >
                                        Save Time ({format12HourTimeIST(rescheduleTime)})
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setRescheduleKey("")}
                                        className="btn-ghost btn-sm"
                                    >
                                        Cancel
                                    </button>
                                </div>
                            </div>
                        ) : null}
                    </div>
                </div>

                {/* Action buttons */}
                <div className="flex shrink-0 flex-wrap gap-2">
                    {!isPublishedSection && card.pendingIds.length > 0 ? (
                        <>
                            <button
                                type="button"
                                disabled={Boolean(busyAction)}
                                onClick={() =>
                                    runCalendarAction(
                                        { action: "publish", itemIds: card.pendingIds },
                                        `publish:${card.key}`
                                    )
                                }
                                className="btn-liquid btn-sm"
                            >
                                {busyAction === `publish:${card.key}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                                Publish Now
                            </button>
                            <button
                                type="button"
                                disabled={Boolean(busyAction)}
                                onClick={() => {
                                    setRescheduleKey(card.key);
                                    const currentKey = stableDateKey(item.scheduled_for);
                                    setRescheduleDay(currentKey || weekDays[1]?.iso || weekDays[0].iso);
                                    setRescheduleTime(istTime12FromIso(item.scheduled_for));
                                }}
                                className="btn-secondary btn-sm rounded-full"
                            >
                                <Clock3 className="h-3.5 w-3.5" />
                                Change Time
                            </button>
                        </>
                    ) : null}
                    <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() =>
                            runCalendarAction(
                                { action: "cancel", itemIds: card.allIds },
                                `cancel:${card.key}`
                            )
                        }
                        className="btn-secondary btn-sm rounded-full text-[var(--danger)]"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                    </button>
                </div>
            </article>
        );
    };

    return (
        <AuthGate allowedRoles="client">
            <DashboardShell
                role="client"
                eyebrow="Weekly Calendar"
                title="Weekly Calendar"
                description="Let ORVA's Campaign Advisor suggest a smart 7-day mix of Posts, Carousels & Stories that you can edit and start — or pick and schedule everything yourself in 12-hour IST."
            >
                <FeedbackMessage type={message.type} className="mb-4">{message.text}</FeedbackMessage>

                <div className="flex flex-col gap-5">
                {/* Overview Stats — Compact summary placed at bottom so main planner opens first on mobile */}
                <section className="order-5 grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
                    <StatCard label="In Pipeline" value={stats.pipelineCount} icon={Rocket} accent="bg-amber-500" />
                    <StatCard label="Pending" value={stats.scheduledCount} icon={CalendarDays} accent="bg-blue-500" />
                    <StatCard label="Posted (7d)" value={stats.publishedCount} icon={CheckCircle2} accent="bg-emerald-500" />
                    <StatCard label="Days Planned" value={stats.daysPlanned} icon={Clock3} accent="bg-indigo-500" />
                </section>

                {/* Live Connection Health Warning when a scheduled platform isn't connected */}
                {!loading && upcomingCards.length > 0 && (!igConnected || !fbConnected) ? (
                    <section className="order-1 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
                        <div>
                            <p className="font-extrabold">
                                {!igConnected && !fbConnected
                                    ? "Connect Instagram & Facebook Page so your pipeline can auto-post"
                                    : !igConnected
                                        ? "Instagram is not connected yet — Facebook will post, Instagram items will wait/fail"
                                        : "Facebook Page is not connected yet — Instagram will post, Facebook items will wait/fail"}
                            </p>
                            <p className="mt-0.5 text-xs text-amber-900/85">
                                ORVA automatically checks and publishes due posts every 5 minutes, 24/7. Make sure your Meta pages are connected.
                            </p>
                        </div>
                        <Link href="/dashboard/connections" className="btn-liquid btn-sm shrink-0">
                            Check Connections →
                        </Link>
                    </section>
                ) : null}

                {/* 7-Day Visual Calendar Strip */}
                <section className="order-3 dashboard-panel p-4 sm:p-5">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h2 className="text-base font-bold text-[var(--ink)] sm:text-lg">Next 7 Days (IST)</h2>
                            <p className="text-xs text-[var(--mid)]">Tap any day to filter upcoming scheduled posts or pick that day.</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <button
                                type="button"
                                onClick={() => setSelectedDateView("all")}
                                className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                                    selectedDateView === "all"
                                        ? "bg-[var(--ink)] text-[var(--white)]"
                                        : "border border-[var(--border)] bg-[var(--white)] text-[var(--mid)]"
                                }`}
                            >
                                All Days ({upcomingCards.length + publishedCards.length})
                            </button>
                            <button
                                type="button"
                                disabled={Boolean(busyAction)}
                                onClick={() =>
                                    runCalendarAction(
                                        { action: automationPaused ? "resume_automation" : "pause_automation" },
                                        "toggle-pause"
                                    )
                                }
                                className="btn-secondary btn-sm rounded-full"
                            >
                                {automationPaused ? <PlayCircle className="h-3.5 w-3.5 text-emerald-600" /> : <PauseCircle className="h-3.5 w-3.5 text-amber-600" />}
                                {automationPaused ? "Resume Auto-Post" : "Pause Auto-Post"}
                            </button>
                            <button
                                type="button"
                                disabled={Boolean(busyAction)}
                                onClick={() => runCalendarAction({ action: "publish_due" }, "publish-due")}
                                className="btn-secondary btn-sm rounded-full"
                            >
                                {busyAction === "publish-due" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                                Run Due Now
                            </button>
                        </div>
                    </div>

                    <div className="flex gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-4 sm:overflow-visible lg:grid-cols-7">
                        {weekDays.map((day) => {
                            const count = dayCounts[day.iso] || 0;
                            const isSelected = selectedDateView === day.iso;
                            return (
                                <button
                                    key={day.iso}
                                    type="button"
                                    onClick={() => {
                                        setSelectedDateView(day.iso);
                                        setScheduleDay(day.iso);
                                    }}
                                    className={`min-w-[96px] shrink-0 cursor-pointer rounded-2xl border-2 p-2.5 text-left transition-all duration-200 sm:min-w-0 sm:p-3 ${
                                        isSelected
                                            ? "border-[var(--accent)] bg-[linear-gradient(135deg,#1b4fd8,#3b72f6)] text-white shadow-md shadow-blue-600/25"
                                            : "border-[var(--border)] bg-[var(--white)] text-[var(--ink)] hover:border-blue-300"
                                    }`}
                                >
                                    <div className="flex items-center justify-between">
                                        <span className={`text-[11px] font-bold uppercase ${isSelected ? "text-white/80" : "text-[var(--muted)]"}`}>
                                            {day.offset === 0 ? "Today" : day.offset === 1 ? "Tomorrow" : day.weekday}
                                        </span>
                                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                                            count > 0
                                                ? isSelected ? "bg-white/25 text-white" : "bg-[var(--accent-light)] text-[var(--accent)]"
                                                : isSelected ? "bg-white/15 text-white/75" : "bg-[var(--surface)] text-[var(--muted)]"
                                        }`}>
                                            {count}
                                        </span>
                                    </div>
                                    <p className="mt-1 text-xl font-black leading-none">{day.dayNum} <span className="text-xs font-semibold opacity-75">{day.monthShort}</span></p>
                                    <p className={`mt-1.5 text-[11px] font-semibold ${isSelected ? "text-white/85" : "text-[var(--mid)]"}`}>
                                        {count > 0 ? `${count} scheduled` : "Open slot"}
                                    </p>
                                </button>
                            );
                        })}
                    </div>
                </section>

                {/* 3-Stage Campaign Pipeline: In Pipeline -> Scheduled -> Already Posted */}
                <section className="order-4 dashboard-panel p-4 sm:p-6">
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="text-xl font-bold text-[var(--ink)]">
                                {selectedDateView === "all"
                                    ? "Your Posting Pipeline & Schedule"
                                    : `${weekDays.find((d) => d.iso === selectedDateView)?.label || selectedDateView} Schedule`}
                            </h2>
                            <p className="text-sm text-[var(--mid)]">
                                {automationPaused
                                    ? "Auto-posting is paused. Resume anytime to let ORVA publish automatically."
                                    : autoPublishing
                                        ? "Publishing due posts from your pipeline right now..."
                                        : "Clearly separated into In Pipeline (due now), Scheduled (upcoming), and Already Posted. Auto-posts every 5 minutes."}
                            </p>
                        </div>

                        {/* Clear 3-Stage Status Filter Pills */}
                        <div className="inline-flex flex-wrap rounded-full border border-[var(--border)] bg-[var(--surface)] p-1">
                            {[
                                { id: "all", label: `All (${filteredPipeline.length + filteredScheduled.length + filteredPublished.length})` },
                                { id: "pipeline", label: `In Pipeline (${filteredPipeline.length})` },
                                { id: "upcoming", label: `Pending (${filteredScheduled.length})` },
                                { id: "published", label: `Already Posted (${filteredPublished.length})` },
                            ].map((tab) => (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setStatusFilter(tab.id)}
                                    className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                                        statusFilter === tab.id
                                            ? tab.id === "pipeline"
                                                ? "bg-amber-500 text-white shadow-sm"
                                                : tab.id === "published"
                                                    ? "bg-emerald-600 text-white shadow-sm"
                                                    : "bg-[var(--ink)] text-[var(--white)] shadow-sm"
                                            : "text-[var(--mid)] hover:text-[var(--ink)]"
                                    }`}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {loading ? (
                        <div className="flex items-center gap-2 py-10 text-sm text-[var(--mid)]">
                            <Loader2 className="h-4 w-4 animate-spin" /> Loading calendar...
                        </div>
                    ) : (filteredPipeline.length === 0 && filteredScheduled.length === 0 && filteredPublished.length === 0) ? (
                        <EmptyState
                            icon={CalendarDays}
                            title="No posts scheduled yet"
                            description="Upload photos, videos & reels in Marketing Content, or use Campaign Advisor / Pick & Schedule Myself below to plan your calendar."
                            action={
                                <Link href="/dashboard/upload-inventory/content" className="btn-liquid mt-4 inline-flex">
                                    Upload Marketing Content
                                </Link>
                            }
                        />
                    ) : (
                        <div className="space-y-7">
                            {/* STAGE 1: IN PIPELINE FOR POSTING (DUE NOW / PUBLISHING / NEEDS RETRY) */}
                            {(statusFilter === "all" || statusFilter === "pipeline") && (filteredPipeline.length > 0 || statusFilter === "pipeline") ? (
                                <div className="rounded-2xl border border-amber-200 bg-amber-50/35 p-4">
                                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                        <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-[0.08em] text-amber-800">
                                            <Rocket className="h-4 w-4 text-amber-600" />
                                            In Pipeline for Posting ({filteredPipeline.length})
                                        </h3>
                                        <div className="flex items-center gap-2">
                                            <span className="text-xs font-semibold text-amber-900/80">
                                                {autoPublishing ? "Auto-publishing now..." : "Due now — auto-posts every 5 mins"}
                                            </span>
                                            {filteredPipeline.length > 0 ? (
                                                <button
                                                    type="button"
                                                    disabled={Boolean(busyAction) || autoPublishing}
                                                    onClick={() => runCalendarAction({ action: "publish_due" }, "publish-due")}
                                                    className="btn-liquid btn-sm"
                                                >
                                                    {(busyAction === "publish-due" || autoPublishing)
                                                        ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                        : <Send className="h-3.5 w-3.5" />}
                                                    Post Pipeline Now
                                                </button>
                                            ) : null}
                                        </div>
                                    </div>
                                    {filteredPipeline.length > 0 ? (
                                        <div className="grid gap-3">
                                            {filteredPipeline.map((card) => renderScheduleCard(card, "pipeline"))}
                                        </div>
                                    ) : (
                                        <div className="rounded-xl border border-dashed border-amber-200 bg-white/70 p-4 text-center text-sm text-[var(--mid)]">
                                            All due posts are cleared — nothing waiting in the pipeline right now!
                                        </div>
                                    )}
                                </div>
                            ) : null}

                            {/* STAGE 2: SCHEDULED UPCOMING */}
                            {(statusFilter === "all" || statusFilter === "upcoming") ? (
                                <div className={statusFilter === "all" && filteredPipeline.length > 0 ? "border-t border-[var(--border)] pt-6" : ""}>
                                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                        <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-[0.08em] text-[var(--accent)]">
                                            <Clock3 className="h-4 w-4" />
                                            Pending — Scheduled Upcoming ({filteredScheduled.length})
                                        </h3>
                                        <span className="text-xs font-semibold text-[var(--mid)]">
                                            Queued for future IST dates &amp; times
                                        </span>
                                    </div>
                                    {filteredScheduled.length > 0 ? (
                                        <div className="grid gap-3">
                                            {filteredScheduled.map((card) => renderScheduleCard(card, "scheduled"))}
                                        </div>
                                    ) : (
                                        <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-5 text-center text-sm text-[var(--mid)]">
                                            No future posts scheduled for this view yet.
                                        </div>
                                    )}
                                </div>
                            ) : null}

                            {/* STAGE 3: ALREADY POSTED (LAST 7 DAYS) */}
                            {(statusFilter === "all" || statusFilter === "published") && filteredPublished.length > 0 ? (
                                <div className={statusFilter === "all" ? "border-t border-[var(--border)] pt-6" : ""}>
                                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                        <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-[0.08em] text-emerald-700">
                                            <CheckCircle2 className="h-4 w-4" />
                                            Already Posted — Last 7 Days ({filteredPublished.length})
                                        </h3>
                                        <span className="text-xs font-semibold text-[var(--mid)]">
                                            Live on your connected Instagram &amp; Facebook pages
                                        </span>
                                    </div>
                                    <div className="grid gap-3">
                                        {filteredPublished.map((card) => renderScheduleCard(card, "published"))}
                                    </div>
                                </div>
                            ) : statusFilter === "published" ? (
                                <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-5 text-center text-sm text-[var(--mid)]">
                                    No posts have been published in the last 7 days yet.
                                </div>
                            ) : null}
                        </div>
                    )}
                </section>

                {/* Planner Section: Campaign Advisor vs Manual Pick & Schedule (TOP / First visible!) */}
                <section className="order-2 dashboard-panel overflow-hidden p-3 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="inline-flex flex-wrap rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1">
                            <button
                                type="button"
                                onClick={() => {
                                    setPlannerMode("advisor");
                                    setPlannerOpen(true);
                                }}
                                className={`flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition sm:text-sm ${
                                    plannerMode === "advisor"
                                        ? "bg-[var(--accent)] text-white shadow-sm"
                                        : "text-[var(--mid)] hover:text-[var(--ink)]"
                                }`}
                            >
                                <Wand2 className="h-4 w-4" />
                                Campaign Advisor (Recommended)
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setPlannerMode("manual");
                                    setPlannerOpen(true);
                                }}
                                className={`flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition sm:text-sm ${
                                    plannerMode === "manual"
                                        ? "bg-[var(--accent)] text-white shadow-sm"
                                        : "text-[var(--mid)] hover:text-[var(--ink)]"
                                }`}
                            >
                                <SlidersHorizontal className="h-4 w-4" />
                                Pick &amp; Schedule Myself
                            </button>
                        </div>

                        <button
                            type="button"
                            onClick={() => setPlannerOpen((v) => !v)}
                            className="btn-secondary btn-sm rounded-full"
                        >
                            {plannerOpen ? "Collapse Planner" : "Open Planner"}
                        </button>
                    </div>

                    {/* MODE 1: CAMPAIGN ADVISOR (Editable 7-Day Plan before finalizing!) */}
                    {plannerOpen && plannerMode === "advisor" ? (
                        <div className="mt-5 space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200/80 bg-[var(--accent-light)]/55 p-4">
                                <div>
                                    <h2 className="flex items-center gap-2 text-base font-extrabold text-[var(--ink)] sm:text-lg">
                                        <Sparkles className="h-4 w-4 text-[var(--accent)]" />
                                        ORVA 7-Day Campaign Advisor
                                    </h2>
                                    <p className="mt-0.5 text-xs text-[var(--mid)] sm:text-sm">
                                        We recommend a balanced mix of Photo Posts, Carousels &amp; Stories. Edit any day, time, product, or format below — nothing is scheduled until you click <strong>Start Campaign</strong>.
                                    </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={regenerateAdvisor}
                                        disabled={!products.length}
                                        className="btn-secondary btn-sm rounded-full"
                                    >
                                        <RefreshCw className="h-3.5 w-3.5" />
                                        Refresh Ideas
                                    </button>
                                    <button
                                        type="button"
                                        onClick={addCustomAdvisorSlot}
                                        disabled={!products.length}
                                        className="btn-secondary btn-sm rounded-full"
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                        Add Slot
                                    </button>
                                </div>
                            </div>

                            {loading ? (
                                <div className="flex items-center gap-2 py-6 text-sm text-[var(--mid)]">
                                    <Loader2 className="h-4 w-4 animate-spin" /> Building suggestions from your products...
                                </div>
                            ) : !products.length ? (
                                <EmptyState
                                    icon={Sparkles}
                                    title="Upload a few products to get your 7-day Campaign Plan"
                                    description="Once your products are uploaded, Campaign Advisor will suggest the best Photo Posts, Carousels & Stories for each day — or switch to 'Pick & Schedule Myself' to upload directly from your phone."
                                    action={
                                        <Link href="/dashboard/inventory/upload" className="btn-liquid mt-4 inline-flex">
                                            Add Products
                                        </Link>
                                    }
                                />
                            ) : (
                                <>
                                    {/* Quick global platform helper */}
                                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs">
                                        <span className="font-bold text-[var(--mid)]">Quick platform toggle for all suggested slots:</span>
                                        <div className="flex flex-wrap gap-2">
                                            {[
                                                { id: "instagram", label: "Instagram", connected: igConnected },
                                                { id: "facebook", label: "Facebook Page", connected: fbConnected },
                                            ].map((ch) => {
                                                const allHave = advisorSlots.length > 0 && advisorSlots.every((s) => s.channels.includes(ch.id));
                                                return (
                                                    <button
                                                        key={ch.id}
                                                        type="button"
                                                        onClick={() => applyChannelsToAllAdvisorSlots(ch.id)}
                                                        className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 font-bold transition ${
                                                            allHave
                                                                ? "border-[var(--accent)] bg-[var(--accent-light)] text-[var(--accent)]"
                                                                : "border-[var(--border)] bg-[var(--white)] text-[var(--mid)]"
                                                        }`}
                                                    >
                                                        <span>{allHave ? "✓" : "+"} {ch.label}</span>
                                                        <span className={`h-2 w-2 rounded-full ${ch.connected ? "bg-emerald-500" : "bg-amber-400"}`} />
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    {/* Editable Advisor Slots */}
                                    <div className="grid grid-cols-1 gap-3">
                                        {advisorSlots.map((slot, idx) => {
                                            const slotProds = slot.productIds.map((id) => productsById.get(id)).filter(Boolean);
                                            const firstImg = slotProds[0]?.cleaned_image_url || slotProds[0]?.image_url || "";
                                            const dayInfo = weekDays.find((d) => d.iso === slot.dayIso) || weekDays[0];
                                            const isEditing = editingSlotId === slot.slotId;
                                            const slotSelectableProducts = slot.format === "reel"
                                                ? products.filter((p) => p.reel_video_url)
                                                : products.filter((p) => p.cleaned_image_url || p.image_url);

                                            return (
                                                <div
                                                    key={slot.slotId}
                                                    className={`w-full min-w-0 overflow-hidden rounded-2xl border-2 p-3 transition sm:p-4 ${
                                                        !slot.enabled
                                                            ? "border-dashed border-[var(--border)] bg-[var(--surface)]/60 opacity-60"
                                                            : isEditing
                                                                ? "border-[var(--accent)] bg-[var(--white)] shadow-md"
                                                                : "border-[var(--border)] bg-[var(--white)] hover:border-blue-300"
                                                    }`}
                                                >
                                                    <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                                        <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:gap-3">
                                                            <input
                                                                type="checkbox"
                                                                checked={slot.enabled}
                                                                onChange={(e) => updateAdvisorSlot(slot.slotId, { enabled: e.target.checked })}
                                                                aria-label={`Include slot ${idx + 1}`}
                                                                className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-blue-700 sm:h-5 sm:w-5"
                                                            />
                                                            <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] sm:h-14 sm:w-14">
                                                                {firstImg ? (
                                                                    // eslint-disable-next-line @next/next/no-img-element
                                                                    <img src={firstImg} alt="Suggested product" className="h-full w-full object-contain p-0.5" />
                                                                ) : (
                                                                    <ImagePlus className="h-5 w-5 text-[var(--muted)]" />
                                                                )}
                                                            </div>
                                                            <div className="min-w-0 flex-1">
                                                                <div className="flex flex-wrap items-center gap-1">
                                                                    <span className="max-w-full break-words rounded-full bg-[var(--ink)] px-2 py-0.5 text-[10px] font-extrabold text-[var(--white)] sm:px-2.5 sm:text-[11px]">
                                                                        {dayInfo.label} ({dayInfo.dayNum} {dayInfo.monthShort}) · {format12HourTimeIST(slot.time)}
                                                                    </span>
                                                                    <span className="dashboard-badge badge-blue text-[10px]">
                                                                        {formatLabels[slot.format]}
                                                                        {slot.format === "carousel" ? ` (${slotProds.length})` : ""}
                                                                    </span>
                                                                    {slot.channels.map((ch) => (
                                                                        <span key={ch} className="dashboard-badge badge-purple text-[10px]">
                                                                            {ch === "facebook" ? "FB" : "Instagram"}
                                                                        </span>
                                                                    ))}
                                                                </div>
                                                                <p className="mt-1 line-clamp-2 break-words text-[13px] font-bold leading-snug text-[var(--ink)] sm:text-sm">
                                                                    {slotProds.length
                                                                        ? slot.format === "carousel"
                                                                            ? `${productName(slotProds[0])} + ${Math.max(0, slotProds.length - 1)} more`
                                                                            : productName(slotProds[0])
                                                                        : "Tap Edit to choose product"}
                                                                </p>
                                                                <p className="mt-0.5 break-words text-[11px] leading-4 text-[var(--mid)] sm:text-xs">{slot.advice}</p>
                                                            </div>
                                                        </div>

                                                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={() => setEditingSlotId(isEditing ? "" : slot.slotId)}
                                                                className="btn-secondary btn-sm rounded-full px-3 text-xs"
                                                            >
                                                                <Edit3 className="h-3.5 w-3.5" />
                                                                {isEditing ? "Done" : "Edit Slot"}
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setAdvisorSlots((cur) => cur.filter((s) => s.slotId !== slot.slotId))}
                                                                className="btn-ghost btn-sm rounded-full px-2.5 text-[var(--danger)]"
                                                                aria-label="Remove suggested slot"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </button>
                                                        </div>
                                                    </div>

                                                    {/* Inline Editor for this advised slot */}
                                                    {isEditing ? (
                                                        <div className="mt-4 space-y-4 rounded-2xl border border-blue-200 bg-[var(--surface)] p-4">
                                                            <div className="grid gap-3 md:grid-cols-2">
                                                                <div>
                                                                    <label className="field-label">Format</label>
                                                                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                                                                        {contentFormats.map((f) => (
                                                                            <button
                                                                                key={f.id}
                                                                                type="button"
                                                                                onClick={() => {
                                                                                    const fallbackProds = f.id === "reel"
                                                                                        ? products.filter((p) => p.reel_video_url).slice(0, 1)
                                                                                        : f.id === "carousel"
                                                                                            ? products.filter((p) => p.cleaned_image_url || p.image_url).slice(0, 3)
                                                                                            : slotProds.slice(0, 1);
                                                                                    updateAdvisorSlot(slot.slotId, {
                                                                                        format: f.id,
                                                                                        productIds: fallbackProds.map((p) => p.id),
                                                                                    });
                                                                                }}
                                                                                className={`cursor-pointer rounded-xl border px-2 py-2 text-xs font-bold transition ${
                                                                                    slot.format === f.id
                                                                                        ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                                                                                        : "border-[var(--border)] bg-[var(--white)] text-[var(--ink)]"
                                                                                }`}
                                                                            >
                                                                                {f.label}
                                                                            </button>
                                                                        ))}
                                                                    </div>
                                                                </div>

                                                                <div>
                                                                    <label className="field-label">Post To</label>
                                                                    <div className="flex flex-wrap gap-2">
                                                                        {[
                                                                            { id: "instagram", label: "Instagram" },
                                                                            { id: "facebook", label: "Facebook Page" },
                                                                        ].map((ch) => {
                                                                            const active = slot.channels.includes(ch.id);
                                                                            return (
                                                                                <button
                                                                                    key={ch.id}
                                                                                    type="button"
                                                                                    onClick={() => {
                                                                                        const next = active
                                                                                            ? slot.channels.filter((x) => x !== ch.id)
                                                                                            : [...slot.channels, ch.id];
                                                                                        updateAdvisorSlot(slot.slotId, { channels: next });
                                                                                    }}
                                                                                    className={`cursor-pointer rounded-full border-2 px-3.5 py-1.5 text-xs font-bold ${
                                                                                        active
                                                                                            ? "border-[var(--accent)] bg-[var(--accent-light)] text-[var(--accent)]"
                                                                                            : "border-[var(--border)] bg-[var(--white)] text-[var(--mid)]"
                                                                                    }`}
                                                                                >
                                                                                    {active ? "✓" : "+"} {ch.label}
                                                                                </button>
                                                                            );
                                                                        })}
                                                                    </div>
                                                                </div>
                                                            </div>

                                                            <div className="grid gap-3 md:grid-cols-2">
                                                                <div>
                                                                    <label className="field-label">Day (Next 7 Days · IST)</label>
                                                                    <select
                                                                        className="form-field text-sm font-bold"
                                                                        value={slot.dayIso}
                                                                        onChange={(e) => updateAdvisorSlot(slot.slotId, { dayIso: e.target.value })}
                                                                    >
                                                                        {weekDays.map((d) => (
                                                                            <option key={d.iso} value={d.iso}>
                                                                                {d.label} ({d.dayNum} {d.monthShort})
                                                                            </option>
                                                                        ))}
                                                                    </select>
                                                                </div>
                                                                <div>
                                                                    <label className="field-label">Time (12-Hour IST)</label>
                                                                    <Time12HourPicker
                                                                        compact
                                                                        value={slot.time}
                                                                        onChange={(nextTime) => updateAdvisorSlot(slot.slotId, { time: nextTime })}
                                                                    />
                                                                </div>
                                                            </div>

                                                            <div>
                                                                <label className="field-label">
                                                                    Choose Product{slot.format === "carousel" ? "s (tap 2–10 slides)" : ""}
                                                                </label>
                                                                {slotSelectableProducts.length ? (
                                                                    <div className="grid max-h-44 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-4 md:grid-cols-6">
                                                                        {slotSelectableProducts.map((p) => {
                                                                            const pIdx = slot.productIds.indexOf(p.id);
                                                                            const isPicked = pIdx >= 0;
                                                                            const img = p.cleaned_image_url || p.image_url;
                                                                            return (
                                                                                <button
                                                                                    key={p.id}
                                                                                    type="button"
                                                                                    onClick={() => toggleAdvisorSlotProduct(slot, p)}
                                                                                    className={`relative cursor-pointer rounded-xl border-2 p-1 text-left transition ${
                                                                                        isPicked
                                                                                            ? "border-[var(--accent)] bg-[var(--accent-light)]"
                                                                                            : "border-[var(--border)] bg-[var(--white)]"
                                                                                    }`}
                                                                                >
                                                                                    <div className="relative aspect-square overflow-hidden rounded-lg bg-[var(--surface)]">
                                                                                        {img ? (
                                                                                            // eslint-disable-next-line @next/next/no-img-element
                                                                                            <img src={img} alt={productName(p)} className="h-full w-full object-contain" />
                                                                                        ) : null}
                                                                                        <span className={`absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-black ${
                                                                                            isPicked ? "bg-[var(--accent)] text-white" : "bg-white/90 text-slate-600"
                                                                                        }`}>
                                                                                            {isPicked ? (slot.format === "carousel" ? pIdx + 1 : "✓") : "+"}
                                                                                        </span>
                                                                                    </div>
                                                                                    <p className="mt-1 truncate text-[11px] font-bold text-[var(--ink)]">{productName(p)}</p>
                                                                                </button>
                                                                            );
                                                                        })}
                                                                    </div>
                                                                ) : (
                                                                    <p className="text-xs text-[var(--mid)]">
                                                                        No products available for this format yet. Try switching format or create a Reel in Reel Studio.
                                                                    </p>
                                                                )}
                                                            </div>

                                                            <div>
                                                                <label className="field-label">Caption</label>
                                                                <textarea
                                                                    rows={3}
                                                                    className="form-field text-sm"
                                                                    value={slot.caption}
                                                                    onChange={(e) => updateAdvisorSlot(slot.slotId, { caption: e.target.value })}
                                                                />
                                                            </div>
                                                        </div>
                                                    ) : null}
                                                </div>
                                            );
                                        })}
                                    </div>

                                    {/* Finalize & Start Campaign Bar */}
                                    <div className="flex flex-col gap-3 rounded-2xl border border-blue-200 bg-[var(--surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
                                        <div className="text-sm">
                                            <p className="font-bold text-[var(--ink)]">
                                                Ready to launch {enabledAdvisorCount} {enabledAdvisorCount === 1 ? "post" : "posts"} for the next 7 days?
                                            </p>
                                            <p className="text-xs text-[var(--mid)]">
                                                You can still edit times, publish early, or remove any post after starting.
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            disabled={startingCampaign || enabledAdvisorCount === 0}
                                            onClick={handleStartAdvisorCampaign}
                                            className="btn-liquid shrink-0 px-6 py-3"
                                        >
                                            {startingCampaign ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />}
                                            {startingCampaign
                                                ? "Starting Campaign..."
                                                : `Start Campaign (${enabledAdvisorCount} ${enabledAdvisorCount === 1 ? "Post" : "Posts"})`}
                                        </button>
                                    </div>
                                </>
                            )}
                        </div>
                    ) : null}

                    {/* MODE 2: MANUAL PICK & SCHEDULE EVERYTHING YOURSELF */}
                    {plannerOpen && plannerMode === "manual" ? (
                        <div className="mt-5 space-y-5">
                            {/* Step 1: Content Type */}
                            <div>
                                <label className="field-label">1. What do you want to schedule?</label>
                                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                                    {contentFormats.map((item) => {
                                        const Icon = item.icon;
                                        const active = format === item.id;
                                        return (
                                            <button
                                                key={item.id}
                                                type="button"
                                                onClick={() => handleSelectFormat(item.id)}
                                                className={`flex cursor-pointer items-center gap-3 rounded-2xl border-2 p-3 text-left transition ${
                                                    active
                                                        ? "border-[var(--accent)] bg-[var(--accent-light)] shadow-sm"
                                                        : "border-[var(--border)] bg-[var(--white)] hover:border-blue-300"
                                                }`}
                                            >
                                                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${active ? "bg-[var(--accent)] text-white" : "bg-[var(--surface)] text-[var(--accent)]"}`}>
                                                    <Icon className="h-5 w-5" />
                                                </span>
                                                <span className="min-w-0">
                                                    <span className="block text-sm font-bold text-[var(--ink)]">{item.label}</span>
                                                    <span className="block truncate text-[11px] text-[var(--mid)]">{item.hint}</span>
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Step 2: Pick from ALL Products OR Upload */}
                            <div>
                                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                    <label className="field-label mb-0">
                                        2. Pick from your products {format === "carousel" ? "(tap 2–10 slides)" : "(tap 1 product)"} or upload from phone
                                    </label>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <label className="btn-secondary btn-sm cursor-pointer rounded-full">
                                            {uploadingVideo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                                            {uploadingVideo ? "Uploading..." : format === "reel" ? "Upload Reel Video" : format === "carousel" ? "Upload Photos" : "Upload from Phone"}
                                            <input
                                                type="file"
                                                accept={format === "reel" ? "video/*" : format === "story" ? "image/*,video/*" : "image/*"}
                                                multiple={format === "carousel"}
                                                className="sr-only"
                                                disabled={uploadingVideo}
                                                onChange={handleUploadMedia}
                                            />
                                        </label>
                                        {format !== "post" ? (
                                            <Link
                                                href={format === "carousel" ? "/dashboard/carousel-studio" : format === "story" ? "/dashboard/story-studio" : "/dashboard/reel-studio"}
                                                className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-light)] px-3 py-1.5 text-xs font-bold text-[var(--accent)] hover:underline"
                                            >
                                                <Sparkles className="h-3.5 w-3.5" />
                                                Design in {formatLabels[format]} Studio →
                                            </Link>
                                        ) : null}
                                    </div>
                                </div>

                                {uploadedSlides.length > 0 ? (
                                    <div className="mb-3 flex flex-wrap gap-2 rounded-2xl border border-emerald-200 bg-[var(--success-bg)] p-3">
                                        {uploadedSlides.map((item, idx) => (
                                            <div key={`${item.name}-${idx}`} className="flex items-center gap-2 rounded-xl bg-[var(--white)] px-3 py-2 text-xs font-bold text-[var(--ink)] shadow-sm">
                                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                                <span className="max-w-44 truncate">{item.name}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => setUploadedSlides((c) => c.filter((_, i) => i !== idx))}
                                                    className="text-[var(--danger)]"
                                                    aria-label="Remove uploaded item"
                                                >
                                                    ×
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                ) : null}

                                {loading ? (
                                    <div className="flex items-center gap-2 py-6 text-sm text-[var(--mid)]">
                                        <Loader2 className="h-4 w-4 animate-spin" /> Loading products...
                                    </div>
                                ) : selectableProducts.length > 0 ? (
                                    <div className="grid max-h-60 grid-cols-2 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
                                        {selectableProducts.map((product) => {
                                            const idx = selectedProducts.findIndex((p) => p.id === product.id);
                                            const active = idx >= 0;
                                            const img = product.cleaned_image_url || product.image_url;
                                            return (
                                                <button
                                                    key={product.id}
                                                    type="button"
                                                    onClick={() => toggleProductSelection(product)}
                                                    className={`group relative cursor-pointer rounded-2xl border-2 p-1.5 text-left transition ${
                                                        active
                                                            ? "border-[var(--accent)] bg-[var(--accent-light)] shadow-sm"
                                                            : "border-[var(--border)] bg-[var(--white)] hover:border-blue-300"
                                                    }`}
                                                >
                                                    <div className="relative aspect-square overflow-hidden rounded-xl bg-[var(--surface)] p-1">
                                                        {img ? (
                                                            // eslint-disable-next-line @next/next/no-img-element
                                                            <img src={img} alt={productName(product)} className="h-full w-full rounded-lg object-contain" />
                                                        ) : (
                                                            <div className="flex h-full w-full items-center justify-center text-[var(--muted)]">
                                                                <Film className="h-6 w-6" />
                                                            </div>
                                                        )}
                                                        <span className={`absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-black shadow ${active ? "bg-[var(--accent)] text-white" : "bg-white/90 text-slate-700"}`}>
                                                            {active ? (format === "carousel" ? idx + 1 : "✓") : "+"}
                                                        </span>
                                                    </div>
                                                    <p className="mt-1.5 truncate text-xs font-bold text-[var(--ink)]">{productName(product)}</p>
                                                    <p className="text-[11px] font-semibold text-[var(--accent)]">{formatINR(product.price || 0)}</p>
                                                </button>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-5 text-center text-sm text-[var(--mid)]">
                                        {format === "reel"
                                            ? "No saved product reels yet — tap 'Upload Reel Video' above or design one in Reel Studio (with music & templates) and schedule it directly!"
                                            : "No uploaded product photos yet — tap 'Upload from Phone' above or add products in Add Products."}
                                    </div>
                                )}
                            </div>

                            {/* Step 3: Date, Time, Platforms & Caption */}
                            <div className="grid gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 lg:grid-cols-2">
                                <div className="space-y-4">
                                    <div>
                                        <label className="field-label">3. Choose Day (Next 7 Days · IST)</label>
                                        <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
                                            {weekDays.map((day) => {
                                                const active = scheduleDay === day.iso;
                                                return (
                                                    <button
                                                        key={day.iso}
                                                        type="button"
                                                        onClick={() => setScheduleDay(day.iso)}
                                                        className={`cursor-pointer rounded-xl border px-1.5 py-2 text-center transition ${
                                                            active
                                                                ? "border-[var(--accent)] bg-[var(--accent)] text-white shadow-sm"
                                                                : "border-[var(--border)] bg-[var(--white)] text-[var(--ink)] hover:border-blue-300"
                                                        }`}
                                                    >
                                                        <span className={`block text-[10px] font-bold ${active ? "text-white/80" : "text-[var(--muted)]"}`}>
                                                            {day.offset === 0 ? "Today" : day.weekday}
                                                        </span>
                                                        <span className="block text-sm font-black">{day.dayNum}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    <div>
                                        <label className="field-label">4. Choose Time (12-Hour IST)</label>
                                        <Time12HourPicker value={scheduleTime} onChange={setScheduleTime} />
                                    </div>

                                    <div>
                                        <label className="field-label">5. Post Automatically To</label>
                                        <div className="flex flex-wrap gap-2">
                                            {[
                                                { id: "instagram", label: "Instagram", connected: igConnected },
                                                { id: "facebook", label: "Facebook Page", connected: fbConnected },
                                            ].map((ch) => {
                                                const active = selectedChannels.includes(ch.id);
                                                return (
                                                    <button
                                                        key={ch.id}
                                                        type="button"
                                                        onClick={() => toggleChannel(ch.id)}
                                                        className={`flex cursor-pointer items-center gap-2 rounded-full border-2 px-4 py-2 text-xs font-bold transition ${
                                                            active
                                                                ? "border-[var(--accent)] bg-[var(--accent-light)] text-[var(--accent)]"
                                                                : "border-[var(--border)] bg-[var(--white)] text-[var(--mid)]"
                                                        }`}
                                                    >
                                                        <span>{active ? "✓" : "+"} {ch.label}</span>
                                                        <span className={`h-2 w-2 rounded-full ${ch.connected ? "bg-emerald-500" : "bg-amber-400"}`} />
                                                    </button>
                                                );
                                            })}
                                        </div>
                                        <p className="mt-1.5 text-[11px] font-medium text-[var(--mid)]">
                                            {selectedChannels.length === 2
                                                ? "This single post will auto-publish to both Instagram and Facebook Page."
                                                : selectedChannels.length === 1
                                                    ? `Will auto-publish to ${selectedChannels[0] === "facebook" ? "Facebook Page" : "Instagram"} only.`
                                                    : "Select at least one platform."}
                                        </p>
                                        {(!igConnected || !fbConnected) && channelsInitialized ? (
                                            <Link href="/dashboard/connections" className="mt-1 inline-block text-xs font-bold text-[var(--accent)] underline">
                                                Connect Instagram or Facebook →
                                            </Link>
                                        ) : null}
                                    </div>
                                </div>

                                <div className="flex flex-col justify-between gap-3">
                                    <div>
                                        <label className="field-label">Caption (Optional for Stories)</label>
                                        <textarea
                                            rows={5}
                                            className="form-field"
                                            value={caption}
                                            onChange={(e) => setCaption(e.target.value)}
                                            placeholder="Write your caption or select a product to auto-fill..."
                                        />
                                    </div>
                                    <button
                                        type="button"
                                        disabled={scheduling || uploadingVideo}
                                        onClick={handleScheduleSubmit}
                                        className="btn-liquid w-full py-3.5"
                                    >
                                        {scheduling ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                                        {scheduling
                                            ? "Scheduling on Calendar..."
                                            : `Schedule ${formatLabels[format]} for ${selectedDayLabel} at ${format12HourTimeIST(scheduleTime)}`}
                                    </button>
                                </div>
                            </div>
                        </div>
                    ) : null}
                </section>
                </div>
            </DashboardShell>
        </AuthGate>
    );
}
