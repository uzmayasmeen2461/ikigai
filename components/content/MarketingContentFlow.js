"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
    CalendarDays,
    Copy,
    Download,
    Film,
    ImageIcon,
    Link2,
    Loader2,
    Megaphone,
    RefreshCw,
    Send,
    Sparkles,
    Trash2,
    Upload,
    Wand2,
} from "lucide-react";
import { supabase } from "../../app/lib/supabase";
import {
    compressImageFileToDataUrl,
    isAnyImageFile,
    isAnyVideoFile,
    uploadImageDataUrlDirect,
    uploadVideoFileDirect,
} from "../../app/lib/uploadMediaClient";
import { AuthGate } from "../AuthGate";
import { DashboardShell } from "../DashboardShell";
import { EmptyState, FeedbackMessage, SectionHeading } from "../DashboardUI";
import { DateTime12HourISTPicker } from "../client/ScheduleOnCalendarBox";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

const CAMPAIGN_PACES = [
    { id: "daily", label: "Smart Daily Mix (1/day · 11:00 AM IST)" },
    { id: "twice_daily", label: "2 per Day (11:00 AM & 6:30 PM IST)" },
    { id: "every_3h", label: "Every 3 Hours" },
    { id: "every_30m", label: "Every 30 Minutes" },
];

function formatISTDateTimeLocal(date = new Date()) {
    const ist = new Date(date.getTime() + IST_OFFSET_MS);
    const year = ist.getUTCFullYear();
    const month = String(ist.getUTCMonth() + 1).padStart(2, "0");
    const day = String(ist.getUTCDate()).padStart(2, "0");
    const hour = String(ist.getUTCHours()).padStart(2, "0");
    const minute = String(Math.floor(ist.getUTCMinutes() / 5) * 5).padStart(2, "0");
    return `${year}-${month}-${day}T${hour}:${minute}:00.000+05:30`;
}

function buildScheduleForPace(index = 0, pace = "daily", base = new Date()) {
    if (pace === "every_30m") {
        return formatISTDateTimeLocal(new Date(base.getTime() + (index + 1) * 30 * 60000));
    }
    if (pace === "every_3h") {
        return formatISTDateTimeLocal(new Date(base.getTime() + (index + 1) * 3 * 60 * 60000));
    }
    const istNow = new Date(base.getTime() + IST_OFFSET_MS);
    const baseDayUtc = Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate());
    if (pace === "twice_daily") {
        const dayOffset = Math.floor(index / 2);
        const isEvening = index % 2 === 1;
        const targetIstMs = baseDayUtc + dayOffset * 86400000 + (isEvening ? 18.5 : 11) * 3600000;
        const targetUtc = new Date(targetIstMs - IST_OFFSET_MS);
        const safeUtc = targetUtc.getTime() <= base.getTime() + 10 * 60000
            ? new Date(targetUtc.getTime() + 86400000)
            : targetUtc;
        return formatISTDateTimeLocal(safeUtc);
    }
    // Default "daily": 1 item per day at 11:00 AM IST (or 5:00 PM IST today if 11 AM passed)
    const firstSlotIstMs = baseDayUtc + 11 * 3600000;
    const startDayOffset = (firstSlotIstMs - IST_OFFSET_MS) <= base.getTime() + 15 * 60000 ? 1 : 0;
    const targetIstMs = baseDayUtc + (index + startDayOffset) * 86400000 + 11 * 3600000;
    return formatISTDateTimeLocal(new Date(targetIstMs - IST_OFFSET_MS));
}

function readableSchedule(value = "") {
    if (!value) return "ORVA will choose the time";
    const [date = "", time = ""] = String(value).split("T");
    const [year, month, day] = date.split("-");
    let [hour, minute] = time.split(":").map((part) => Number.parseInt(part, 10));
    if (!Number.isFinite(hour)) return "ORVA will choose the time";
    const suffix = hour >= 12 ? "PM" : "AM";
    hour = hour % 12 || 12;
    return `${day}/${month}/${year}, ${hour}:${String(minute || 0).padStart(2, "0")} ${suffix} IST`;
}

function interleaveMedia(items = []) {
    const videos = items.filter((item) => item.mediaKind === "video");
    const images = items.filter((item) => item.mediaKind !== "video");
    if (!videos.length || !images.length) return items;
    const result = [];
    const maxLen = Math.max(videos.length, images.length);
    for (let i = 0; i < maxLen; i += 1) {
        if (videos[i]) result.push(videos[i]);
        if (images[i]) result.push(images[i]);
    }
    return result;
}

function withCampaignSchedules(items = [], pace = "daily", existingCount = 0) {
    const base = new Date();
    return items.map((item, index) => ({
        ...item,
        scheduledFor: buildScheduleForPace(existingCount + index, pace, base),
    }));
}

function isVideoFile(file) {
    return isAnyVideoFile(file);
}

function isImageFile(file) {
    return isAnyImageFile(file);
}

function cleanTitle(fileName = "", index = 1, isVideo = false) {
    const title = String(fileName || "")
        .replace(/\.[a-z0-9]+$/i, "")
        .replace(/[-_]+/g, " ")
        .replace(/[^a-z0-9 ]/gi, " ")
        .replace(/\s+/g, " ")
        .trim();

    if (!title || title.length > 48) {
        return `${isVideo ? "Marketing Reel" : "Marketing Post"} ${String(index).padStart(2, "0")}`;
    }
    return title.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function inferMarketingAngle(title = "", index = 0) {
    const text = title.toLowerCase();
    if (/(sale|offer|discount|deal|price|save)/.test(text)) return "offer";
    if (/(new|launch|arrival|fresh|latest)/.test(text)) return "launch";
    if (/(service|consult|setup|support|solution|business)/.test(text)) return "service";
    if (/(beauty|skin|serum|makeup|salon|cosmetic)/.test(text)) return "beauty";
    if (/(fashion|dress|kurti|bag|shoe|wear|style)/.test(text)) return "fashion";
    if (/(food|restaurant|cafe|kitchen|menu)/.test(text)) return "food";
    return ["trust", "discovery", "growth", "brand"][index % 4];
}

function createMarketingCopy(title = "Your Business", index = 0, isVideo = false) {
    const angle = inferMarketingAngle(title, index);
    const medium = isVideo ? "reel" : "post";
    const templates = {
        offer: {
            hook: `${title} is ready to grab attention.`,
            body: `Turn this offer into a scroll-stopping ${medium} that tells customers what is available, why it matters, and how to act right now.`,
            cta: "Message us today to claim this offer",
        },
        launch: {
            hook: `New from ${title}.`,
            body: `Give your audience a fresh reason to notice your business. Share the launch in this ${medium} and make the next step simple.`,
            cta: "DM us to know more",
        },
        service: {
            hook: `${title} makes everyday life easier.`,
            body: "Show customers clearly how you help, what problem you solve, and why choosing you saves them time and effort.",
            cta: "Message us to book now",
        },
        beauty: {
            hook: `${title} deserves a closer look.`,
            body: `Create a polished beauty ${medium} that feels premium, highlights the result customers want, and invites them to ask for details.`,
            cta: "DM us for details and availability",
        },
        fashion: {
            hook: `${title} is made to stand out.`,
            body: `Turn this look into a stylish ${medium} with a clear story, confident tone, and a simple message-to-order CTA.`,
            cta: "Message us to shop this look",
        },
        food: {
            hook: `${title} is the kind of update customers notice.`,
            body: "Make your menu or homemade offer easy to discover with warm, clear copy ready for instant WhatsApp or DM orders.",
            cta: "Message us to order",
        },
        trust: {
            hook: `${title} helps customers trust your brand faster.`,
            body: `Use this ${medium} to show your business clearly, explain the value you provide, and turn viewers into real enquiries.`,
            cta: "Message us to get started",
        },
        discovery: {
            hook: `${title} should not stay hidden online.`,
            body: `A strong ${medium} helps more people discover what you offer, remember your brand, and reach out when they are ready.`,
            cta: "Follow us and send a message",
        },
        growth: {
            hook: `${title} is a smart growth moment.`,
            body: `Use this ${medium} to boost reach, stay consistent on Instagram & Facebook, and turn views into sales.`,
            cta: "DM us to grow with us",
        },
        brand: {
            hook: `${title} is part of your brand story.`,
            body: `Make this ${medium} work harder with a clear hook, a confident promise, and a direct action customers can take today.`,
            cta: "Message us today",
        },
    };

    const selected = templates[angle] || templates.brand;
    return {
        caption: `${selected.hook}\n\n${selected.body}`,
        cta: selected.cta,
    };
}

function extractVideoThumbnail(file) {
    return new Promise((resolve) => {
        try {
            const url = URL.createObjectURL(file);
            const video = document.createElement("video");
            video.muted = true;
            video.playsInline = true;
            video.preload = "metadata";
            let settled = false;
            const finish = (thumb = "") => {
                if (settled) return;
                settled = true;
                URL.revokeObjectURL(url);
                resolve(thumb);
            };
            const timeout = window.setTimeout(() => finish(""), 4500);

            video.onloadeddata = () => {
                try {
                    const seekTo = Number.isFinite(video.duration) && video.duration > 1.2 ? 0.8 : 0.1;
                    video.currentTime = seekTo;
                } catch {
                    capture();
                }
            };
            const capture = () => {
                window.clearTimeout(timeout);
                try {
                    const w = Math.min(720, video.videoWidth || 720);
                    const h = Math.round(w * ((video.videoHeight || 1280) / Math.max(1, video.videoWidth || 720)));
                    const canvas = document.createElement("canvas");
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext("2d");
                    if (ctx) {
                        ctx.drawImage(video, 0, 0, w, h);
                        finish(canvas.toDataURL("image/jpeg", 0.78));
                        return;
                    }
                } catch {
                    // fall back
                }
                finish("");
            };
            video.onseeked = capture;
            video.onerror = () => {
                window.clearTimeout(timeout);
                finish("");
            };
            video.src = url;
        } catch {
            resolve("");
        }
    });
}

async function fileToContentItem(file, index, pace = "daily") {
    const videoMode = isVideoFile(file);
    const title = cleanTitle(file.name, index, videoMode);
    const copy = createMarketingCopy(title, index, videoMode);
    const baseItem = {
        id: `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`,
        fileName: file.name,
        mediaKind: videoMode ? "video" : "image",
        title,
        caption: copy.caption,
        cta: copy.cta,
        hashtags: videoMode
            ? "#ORVA #Reels #LocalBusiness #DigitalGrowth"
            : "#ORVA #LocalBusiness #DigitalGrowth",
        link: "https://www.orva.digital",
        scheduledFor: buildScheduleForPace(index - 1, pace),
        uploadingVideo: videoMode,
        uploadError: "",
    };

    if (videoMode) {
        const previewUrl = URL.createObjectURL(file);
        const thumbnailUrl = await extractVideoThumbnail(file);
        return {
            ...baseItem,
            rawFile: file,
            previewUrl,
            thumbnailUrl,
            imageUrl: thumbnailUrl,
            videoUrl: "",
        };
    }

    const dataUrl = await compressImageFileToDataUrl(file);
    return {
        ...baseItem,
        imageUrl: dataUrl,
        previewUrl: dataUrl,
        thumbnailUrl: dataUrl,
        videoUrl: "",
    };
}

function buildPostText(post) {
    return [
        post.caption,
        "",
        post.cta,
        post.link ? `Link: ${post.link}` : "",
        "",
        post.hashtags || "#ORVA #LocalBusiness #DigitalGrowth #SmallBusiness",
    ].filter(Boolean).join("\n");
}

function escapeCsv(value = "") {
    return `"${String(value || "").replaceAll('"', '""')}"`;
}

function downloadCsv(posts) {
    const headers = ["file_name", "type", "title", "caption", "cta", "hashtags", "link", "scheduled_for"];
    const rows = posts.map((post) => [
        post.fileName,
        post.mediaKind === "video" ? "Video / Reel" : "Image Post",
        post.title,
        post.caption,
        post.cta,
        post.hashtags,
        post.link,
        post.scheduledFor,
    ]);
    const csv = [headers.join(","), ...rows.map((row) => row.map(escapeCsv).join(","))].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "orva-marketing-campaign-plan.csv";
    link.click();
    URL.revokeObjectURL(url);
}

export function MarketingContentFlow() {
    const router = useRouter();
    const [posts, setPosts] = useState([]);
    const [campaignName, setCampaignName] = useState("Marketing Content Campaign");
    const [campaignPace, setCampaignPace] = useState("daily");
    const [message, setMessage] = useState({ type: "", text: "" });
    const [analyzingIds, setAnalyzingIds] = useState([]);
    const [savingToScheduler, setSavingToScheduler] = useState(false);
    const [schedulerResult, setSchedulerResult] = useState(null);
    const [selectedPlatforms, setSelectedPlatforms] = useState(["instagram_post", "facebook_post"]);
    const [isDragging, setIsDragging] = useState(false);

    const hasPosts = posts.length > 0;
    const uploadingAnyVideo = useMemo(() => posts.some((p) => p.uploadingVideo), [posts]);
    const imageCount = useMemo(() => posts.filter((p) => p.mediaKind !== "video").length, [posts]);
    const videoCount = useMemo(() => posts.filter((p) => p.mediaKind === "video").length, [posts]);
    const completedPosts = useMemo(
        () => posts.filter((post) => {
            const hasMedia = post.mediaKind === "video" ? Boolean(post.videoUrl) : Boolean(post.imageUrl);
            return hasMedia && post.caption.trim() && post.cta.trim();
        }),
        [posts]
    );
    const isAnalyzing = (id) => analyzingIds.includes(id);

    const getAccessToken = async () => {
        const { data } = await supabase.auth.getSession();
        return data.session?.access_token || "";
    };

    const uploadVideoAsset = async (item, accessToken = "") => {
        if (!item.rawFile) return "";
        setPosts((current) => current.map((post) => post.id === item.id ? {
            ...post,
            uploadingVideo: true,
            uploadProgress: 5,
            uploadError: "",
        } : post));
        try {
            const token = accessToken || await getAccessToken();
            const result = await uploadVideoFileDirect(item.rawFile, {
                label: item.title || item.fileName || "marketing-reel",
                token,
                onProgress: (pct) => {
                    setPosts((current) => current.map((post) => post.id === item.id ? {
                        ...post,
                        uploadProgress: pct,
                    } : post));
                },
            });
            setPosts((current) => current.map((post) => post.id === item.id ? {
                ...post,
                videoUrl: result.url,
                uploadingVideo: false,
                uploadProgress: 100,
                uploadError: "",
                rawFile: undefined,
            } : post));
            return result.url;
        } catch (err) {
            setPosts((current) => current.map((post) => post.id === item.id ? {
                ...post,
                uploadingVideo: false,
                uploadError: err?.message || "Video upload failed.",
            } : post));
            setMessage({ type: "error", text: err?.message || `Could not upload ${item.fileName}.` });
            return "";
        }
    };

    const analyzeItem = async (post, index = 0, accessToken = "") => {
        setAnalyzingIds((current) => current.includes(post.id) ? current : [...current, post.id]);
        try {
            const token = accessToken || await getAccessToken();
            const response = await fetch("/api/marketing-content/analyze-image", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    image_url: post.thumbnailUrl || post.imageUrl || "",
                    media_kind: post.mediaKind || "image",
                    index: index + 1,
                    context: post.title,
                }),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.error || "Could not read this content item.");

            setPosts((current) => current.map((item) => item.id === post.id ? {
                ...item,
                title: result.title || item.title,
                caption: result.caption || item.caption,
                cta: result.cta || item.cta,
                hashtags: result.hashtags || item.hashtags,
                aiReady: Boolean(result.configured),
            } : item));

            return result;
        } catch (error) {
            const fallback = createMarketingCopy(post.title, index + 1, post.mediaKind === "video");
            setPosts((current) => current.map((item) => item.id === post.id ? {
                ...item,
                caption: item.caption || fallback.caption,
                cta: item.cta || fallback.cta,
            } : item));
            setMessage({ type: "warning", text: error.message || "AI fallback caption applied. You can edit any text below." });
            return null;
        } finally {
            setAnalyzingIds((current) => current.filter((id) => id !== post.id));
        }
    };

    const processUploadedBatch = async (items, existingCount) => {
        const token = await getAccessToken();
        const videosToUpload = items.filter((item) => item.mediaKind === "video" && item.rawFile);

        if (videosToUpload.length) {
            setMessage({
                type: "info",
                text: `Uploading ${videosToUpload.length} video${videosToUpload.length === 1 ? "" : "s"} and designing captions for ${items.length} content item${items.length === 1 ? "" : "s"}...`,
            });
        } else {
            setMessage({
                type: "info",
                text: `AI is reading ${items.length} marketing item${items.length === 1 ? "" : "s"} and designing your campaign...`,
            });
        }

        // Upload videos in parallel while AI reads visual frames sequentially
        const uploadPromise = Promise.all(videosToUpload.map((item) => uploadVideoAsset(item, token)));

        for (let index = 0; index < items.length; index += 1) {
            await analyzeItem(items[index], existingCount + index, token);
        }

        const uploadResults = await uploadPromise;
        const failedVideos = uploadResults.filter((url) => !url).length;
        if (failedVideos > 0) {
            setMessage({
                type: "warning",
                text: `${failedVideos} video${failedVideos === 1 ? "" : "s"} could not finish uploading. Tap "Retry upload" on the card below to try again.`,
            });
        } else {
            setMessage({
                type: "success",
                text: `Campaign draft ready for ${items.length} item${items.length === 1 ? "" : "s"}! Review schedules below and click Design & Launch Campaign.`,
            });
        }
    };

    const ingestFiles = async (rawFileList) => {
        const accepted = Array.from(rawFileList || [])
            .filter((file) => isImageFile(file) || isVideoFile(file))
            .slice(0, 40);
        if (!accepted.length) {
            setMessage({ type: "warning", text: "Please select any photo or video file from your phone or computer." });
            return;
        }

        const existingCount = posts.length;
        const nextItems = [];
        for (let idx = 0; idx < accepted.length; idx += 1) {
            const item = await fileToContentItem(accepted[idx], existingCount + idx + 1, campaignPace);
            nextItems.push(item);
        }

        setPosts((current) => {
            const combined = [...current, ...nextItems];
            return combined;
        });

        queueMicrotask(() => processUploadedBatch(nextItems, existingCount));
    };

    const handleFiles = async (event) => {
        const files = Array.from(event.target.files || []);
        event.target.value = "";
        if (!files.length) return;
        await ingestFiles(files);
    };

    const handleDrop = async (event) => {
        event.preventDefault();
        setIsDragging(false);
        const files = Array.from(event.dataTransfer?.files || []);
        if (!files.length) return;
        await ingestFiles(files);
    };

    const autoDesignCampaignOrder = (nextPace = campaignPace) => {
        setCampaignPace(nextPace);
        setPosts((current) => {
            const mixed = interleaveMedia(current);
            return withCampaignSchedules(mixed, nextPace, 0);
        });
        setMessage({
            type: "success",
            text: "ORVA organized your images, videos & reels into a balanced IST campaign schedule!",
        });
    };

    const updatePost = (id, patch) => {
        setPosts((current) => current.map((post) => post.id === id ? { ...post, ...patch } : post));
    };

    const removePost = (id) => {
        setPosts((current) => current.filter((item) => item.id !== id));
        setMessage({ type: "success", text: "Marketing item removed." });
    };

    const generateCaption = async (post, index = 0) => {
        const result = await analyzeItem(post, index);
        if (result) setMessage({ type: "success", text: "AI refreshed the title, caption & hashtags." });
    };

    const copyPost = async (post) => {
        await navigator.clipboard?.writeText(buildPostText(post));
        setMessage({ type: "success", text: "Caption copied." });
    };

    const togglePlatform = (platform) => {
        setSelectedPlatforms((current) => {
            if (current.includes(platform)) {
                const next = current.filter((item) => item !== platform);
                return next.length ? next : current;
            }
            return [...current, platform];
        });
    };

    const saveToScheduler = async () => {
        if (uploadingAnyVideo) {
            setMessage({ type: "info", text: "Please wait a few seconds for your videos to finish uploading." });
            return;
        }
        if (!completedPosts.length) {
            setMessage({ type: "error", text: "Upload at least one image, video, or reel with a caption & CTA before launching your campaign." });
            return;
        }
        setSavingToScheduler(true);
        setSchedulerResult(null);
        setMessage({ type: "info", text: "Designing & scheduling your marketing content campaign..." });
        try {
            const token = await getAccessToken();
            const payloadPosts = await Promise.all(
                completedPosts.map(async (post) => {
                    const resolvedImageUrl = post.mediaKind === "video"
                        ? ""
                        : await uploadImageDataUrlDirect(post.imageUrl, {
                            label: post.title || post.fileName || "marketing",
                            token,
                        });
                    return {
                        id: post.id,
                        fileName: post.fileName,
                        mediaKind: post.mediaKind,
                        imageUrl: resolvedImageUrl,
                        videoUrl: post.mediaKind === "video" ? post.videoUrl : "",
                        mediaUrl: post.mediaKind === "video" ? post.videoUrl : resolvedImageUrl,
                        title: post.title,
                        caption: post.caption,
                        cta: post.cta,
                        hashtags: post.hashtags,
                        link: post.link,
                        scheduledFor: post.scheduledFor,
                    };
                })
            );

            const response = await fetch("/api/marketing-content/schedule", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    posts: payloadPosts,
                    selectedPlatforms,
                    name: campaignName.trim() || "Marketing Content Campaign",
                }),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.error || "Could not schedule marketing content campaign.");
            setSchedulerResult(result);
            setMessage({ type: "success", text: result.message || "Marketing content campaign scheduled on your Calendar!" });
            router.push(`/dashboard?view=growth-autopilot&created=1&count=${completedPosts.length}`);
        } catch (error) {
            setMessage({ type: "error", text: error.message || "Could not schedule marketing content campaign." });
        } finally {
            setSavingToScheduler(false);
        }
    };

    return (
        <AuthGate allowedRoles="client">
            <DashboardShell
                role="client"
                eyebrow="Marketing Content"
                title="Upload Marketing Content & Design Campaign"
                description="Drop all the images, videos, and reels you already have. ORVA writes AI captions & hashtags and builds your Instagram & Facebook posting campaign automatically."
            >
                <FeedbackMessage type={message.type} className="mb-5">{message.text}</FeedbackMessage>

                <section className="dashboard-panel p-4 sm:p-6">
                    <SectionHeading
                        title="Dump your marketing content here"
                        description="Upload photos, promo graphics, videos, and reels together in one go. ORVA detects each format, generates captions, and schedules everything for Instagram & Facebook."
                        action={hasPosts ? (
                            <button type="button" className="btn-secondary btn-sm rounded-full" onClick={() => downloadCsv(posts)}>
                                <Download className="h-4 w-4" />
                                Download plan
                            </button>
                        ) : null}
                    />

                    <label
                        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                        onDragLeave={() => setIsDragging(false)}
                        onDrop={handleDrop}
                        className={`mt-4 flex min-h-40 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-8 text-center transition sm:py-10 ${
                            isDragging
                                ? "border-[var(--accent)] bg-blue-100/70 scale-[1.01]"
                                : "border-[var(--accent)] bg-[var(--accent-light)] hover:-translate-y-0.5 hover:bg-white hover:shadow-xl hover:shadow-[rgba(27,79,216,0.12)]"
                        }`}
                    >
                        <div className="flex items-center gap-2 text-[var(--accent)]">
                            <Upload className="h-7 w-7 sm:h-8 sm:w-8" />
                            <Film className="h-6 w-6 sm:h-7 sm:w-7" />
                        </div>
                        <span className="mt-3 text-base font-extrabold text-[var(--ink)]">
                            Tap or drop Images, Videos &amp; Reels
                        </span>
                        <span className="mt-1 text-xs leading-5 text-[var(--mid)] sm:text-sm">
                            Any photo or phone camera video — any format &amp; size (MP4, iPhone MOV, Android 3GP, MKV, WebM, AVI). ORVA auto-optimizes every video for Instagram &amp; Facebook Reels.
                        </span>
                        <input
                            type="file"
                            accept="image/*,video/*,.heic,.heif,.mov,.mp4,.webm,.mkv,.avi,.3gp,.3g2,.m4v,.mpeg,.mpg,.ogv,.wmv,.flv,.ts,.mts,.m2ts"
                            multiple
                            className="hidden"
                            onChange={handleFiles}
                        />
                    </label>
                </section>

                {/* Smart Campaign Designer Bar */}
                {hasPosts ? (
                    <section className="dashboard-panel mt-5 p-4 sm:p-5">
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                            <div className="grid flex-1 gap-3 sm:grid-cols-2">
                                <div>
                                    <label className="field-label">Campaign Name</label>
                                    <input
                                        className="form-field py-2 text-sm font-semibold"
                                        value={campaignName}
                                        onChange={(e) => setCampaignName(e.target.value)}
                                        placeholder="Marketing Content Campaign"
                                    />
                                </div>
                                <div>
                                    <label className="field-label">Campaign Schedule Pace</label>
                                    <select
                                        className="form-field py-2 text-sm font-semibold"
                                        value={campaignPace}
                                        onChange={(e) => autoDesignCampaignOrder(e.target.value)}
                                    >
                                        {CAMPAIGN_PACES.map((p) => (
                                            <option key={p.id} value={p.id}>{p.label}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => autoDesignCampaignOrder(campaignPace)}
                                className="btn-secondary rounded-full text-xs sm:text-sm"
                            >
                                <Wand2 className="h-4 w-4 text-[var(--accent)]" />
                                Auto-Mix Reels &amp; Posts
                            </button>
                        </div>
                        <p className="mt-3 text-xs font-bold text-[var(--mid)]">
                            Loaded: <span className="text-[var(--ink)]">{imageCount} Image{imageCount === 1 ? "" : "s"}</span> ·{" "}
                            <span className="text-[var(--accent)]">{videoCount} Video{videoCount === 1 ? "" : "s"} / Reel{videoCount === 1 ? "" : "s"}</span> ·{" "}
                            Videos automatically publish as Instagram &amp; Facebook Reels.
                        </p>
                    </section>
                ) : null}

                <section className="dashboard-panel mt-5 p-4 sm:p-6">
                    <SectionHeading
                        title="Review your designed campaign"
                        description="Edit any title, caption, CTA, or 12-hour IST schedule time below — then launch your campaign to Growth Autopilot."
                    />

                    {!hasPosts ? (
                        <EmptyState
                            icon={Upload}
                            title="No marketing content uploaded yet"
                            description="Upload your photos, posters, videos, or reels above — ORVA will write captions and design your full posting campaign."
                        />
                    ) : (
                        <div className="mt-4 grid gap-5">
                            {posts.map((post, index) => {
                                const isVideo = post.mediaKind === "video";
                                return (
                                    <article key={post.id} className="interactive-tile grid gap-5 rounded-2xl border border-[var(--border)] bg-white p-4 lg:grid-cols-[240px_1fr]">
                                        <div>
                                            <div className="relative aspect-[4/5] overflow-hidden rounded-2xl border border-[var(--border)] bg-slate-950/5 sm:aspect-square">
                                                {isVideo ? (
                                                    <video
                                                        src={post.videoUrl || post.previewUrl}
                                                        poster={post.thumbnailUrl || undefined}
                                                        controls
                                                        playsInline
                                                        muted
                                                        className="h-full w-full bg-slate-950 object-contain"
                                                    />
                                                ) : post.imageUrl ? (
                                                    /* eslint-disable-next-line @next/next/no-img-element */
                                                    <img src={post.imageUrl} alt={post.title} className="h-full w-full object-contain" />
                                                ) : (
                                                    <div className="flex h-full items-center justify-center text-[var(--muted)]">
                                                        <ImageIcon className="h-8 w-8" />
                                                    </div>
                                                )}
                                                <span
                                                    className={`pointer-events-none absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-extrabold shadow ${
                                                        isVideo ? "bg-indigo-600 text-white" : "bg-white/95 text-slate-800"
                                                    }`}
                                                >
                                                    {isVideo ? <Film className="h-3 w-3" /> : <ImageIcon className="h-3 w-3" />}
                                                    {isVideo ? "Video / Reel" : "Image Post"}
                                                </span>
                                            </div>

                                            {post.uploadingVideo ? (
                                                <p className="mt-2 flex items-center gap-1.5 text-xs font-bold text-[var(--accent)]">
                                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                    Uploading &amp; optimizing video{post.uploadProgress ? ` (${post.uploadProgress}%)` : "..."}
                                                </p>
                                            ) : post.uploadError ? (
                                                <div className="mt-2 flex flex-wrap items-center gap-2">
                                                    <p className="text-xs font-bold text-red-600">{post.uploadError}</p>
                                                    {post.rawFile ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => uploadVideoAsset(post)}
                                                            className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-[var(--accent)] hover:bg-blue-100"
                                                        >
                                                            <RefreshCw className="h-3 w-3" />
                                                            Retry upload
                                                        </button>
                                                    ) : null}
                                                </div>
                                            ) : isVideo && post.videoUrl ? (
                                                <p className="mt-2 text-xs font-bold text-emerald-700">Video uploaded &amp; ready for Reels ✓</p>
                                            ) : null}

                                            <div className="mt-3 flex items-center justify-between gap-2 text-xs text-[var(--muted)]">
                                                <span className="font-bold">Item #{index + 1}</span>
                                                <button
                                                    type="button"
                                                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-red-100 bg-red-50 px-3 py-1.5 font-bold text-red-600 transition hover:bg-red-100"
                                                    onClick={() => removePost(post.id)}
                                                    aria-label={`Delete ${post.title}`}
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                    Delete
                                                </button>
                                            </div>
                                        </div>

                                        <div className="grid gap-3">
                                            <div className="flex flex-wrap items-start justify-between gap-2">
                                                <div>
                                                    <p className="text-xs font-black uppercase tracking-[0.14em] text-[var(--muted)]">
                                                        {isVideo ? "Video / Reel Campaign Item" : "Image Campaign Item"}
                                                    </p>
                                                    <p className="mt-0.5 text-xs font-semibold text-[var(--mid)] sm:text-sm">
                                                        {isAnalyzing(post.id)
                                                            ? `AI is analyzing this ${isVideo ? "video" : "image"} and writing your caption...`
                                                            : "Review or edit the AI title, caption & IST schedule time."}
                                                    </p>
                                                </div>
                                            </div>
                                            <input
                                                className="form-field py-2 text-sm font-bold"
                                                value={post.title}
                                                onChange={(event) => updatePost(post.id, { title: event.target.value })}
                                                placeholder="Title"
                                            />
                                            <textarea
                                                className="form-field min-h-24 text-sm"
                                                value={post.caption}
                                                onChange={(event) => updatePost(post.id, { caption: event.target.value })}
                                                placeholder="Caption"
                                            />
                                            <input
                                                className="form-field py-2 text-sm"
                                                value={post.hashtags || ""}
                                                onChange={(event) => updatePost(post.id, { hashtags: event.target.value })}
                                                placeholder="#ORVA #LocalBusiness #DigitalGrowth"
                                            />
                                            <div className="grid gap-3 md:grid-cols-2">
                                                <label className="relative">
                                                    <Megaphone className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
                                                    <input
                                                        className="form-field py-2 pl-11 text-sm"
                                                        value={post.cta}
                                                        onChange={(event) => updatePost(post.id, { cta: event.target.value })}
                                                        placeholder="CTA"
                                                    />
                                                </label>
                                                <label className="relative">
                                                    <Link2 className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
                                                    <input
                                                        className="form-field py-2 pl-11 text-sm"
                                                        value={post.link}
                                                        onChange={(event) => updatePost(post.id, { link: event.target.value })}
                                                        placeholder="Website or WhatsApp link"
                                                    />
                                                </label>
                                            </div>
                                            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]/60 p-3">
                                                <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-[var(--muted)]">
                                                    <CalendarDays className="h-3.5 w-3.5 text-[var(--accent)]" />
                                                    Schedule Date &amp; Time (12-Hour IST)
                                                </div>
                                                <DateTime12HourISTPicker
                                                    value={post.scheduledFor}
                                                    onChange={(nextIso) => updatePost(post.id, { scheduledFor: nextIso })}
                                                />
                                            </div>
                                            <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--muted)]">
                                                Scheduled: {readableSchedule(post.scheduledFor)}
                                            </p>
                                            <div className="flex flex-wrap gap-2">
                                                <button
                                                    type="button"
                                                    className="btn-primary btn-sm rounded-full"
                                                    disabled={isAnalyzing(post.id)}
                                                    onClick={() => generateCaption(post, index)}
                                                >
                                                    {isAnalyzing(post.id) ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                                                    {isAnalyzing(post.id) ? "Writing..." : "Refresh AI Caption"}
                                                </button>
                                                <button type="button" className="btn-secondary btn-sm rounded-full" onClick={() => copyPost(post)}>
                                                    <Copy className="h-4 w-4" />
                                                    Copy Caption
                                                </button>
                                            </div>
                                        </div>
                                    </article>
                                );
                            })}
                        </div>
                    )}

                    {hasPosts ? (
                        <div className="mt-6 rounded-2xl border border-blue-200 bg-blue-50/90 p-4 text-sm leading-6 text-blue-950 sm:p-5">
                            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                                <div>
                                    <p className="font-extrabold">
                                        {completedPosts.length} of {posts.length} marketing item{posts.length === 1 ? "" : "s"} ready to launch
                                        {uploadingAnyVideo ? " (finishing video upload...)" : ""}
                                    </p>
                                    <p className="text-xs text-blue-900/80 sm:text-sm">
                                        Images publish as Feed Posts and Videos publish as Reels on your selected channels.
                                    </p>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-blue-200 bg-white px-3.5 py-2 text-xs font-extrabold text-blue-900 sm:text-sm">
                                        <input
                                            type="checkbox"
                                            checked={selectedPlatforms.includes("instagram_post")}
                                            onChange={() => togglePlatform("instagram_post")}
                                        />
                                        Instagram (Posts &amp; Reels)
                                    </label>
                                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-blue-200 bg-white px-3.5 py-2 text-xs font-extrabold text-blue-900 sm:text-sm">
                                        <input
                                            type="checkbox"
                                            checked={selectedPlatforms.includes("facebook_post")}
                                            onChange={() => togglePlatform("facebook_post")}
                                        />
                                        Facebook (Posts &amp; Reels)
                                    </label>
                                </div>
                            </div>
                            <div className="mt-4 flex flex-wrap gap-3">
                                <button
                                    type="button"
                                    className="btn-liquid"
                                    disabled={savingToScheduler || uploadingAnyVideo || !completedPosts.length}
                                    onClick={saveToScheduler}
                                >
                                    {savingToScheduler ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                                    {savingToScheduler
                                        ? "Designing & Scheduling..."
                                        : uploadingAnyVideo
                                            ? "Uploading Videos..."
                                            : "Design & Launch Campaign →"}
                                </button>
                                <a className="btn-secondary rounded-full" href="/dashboard?view=growth-autopilot">
                                    Open Weekly Calendar
                                </a>
                            </div>
                            {schedulerResult?.campaign?.id ? (
                                <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-800">
                                    Scheduled {schedulerResult.items?.length || 0} campaign item{schedulerResult.items?.length === 1 ? "" : "s"} on your Weekly Calendar!
                                </div>
                            ) : null}
                        </div>
                    ) : null}
                </section>
            </DashboardShell>
        </AuthGate>
    );
}
