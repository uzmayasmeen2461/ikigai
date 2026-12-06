"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Loader2, Music, Pause, Play, Upload, Volume2, VolumeX } from "lucide-react";
import { reelMusicLibrary } from "../../app/lib/reels";
import { getAuthToken } from "../../app/lib/supabase";

const moodTabs = [
    { id: "all", label: "All Tracks" },
    { id: "trendy", label: "Trendy" },
    { id: "festive", label: "Festive" },
    { id: "luxury", label: "Luxury" },
    { id: "soft", label: "Soft & Chill" },
];

export function MusicPicker({
    selectedUrl = "",
    selectedName = "",
    onChange,
    onFeedback,
    label = "Add Background Music",
    helper = "Tap ▶ to preview any track, or upload your own MP3 / M4A / WAV music.",
}) {
    const [mood, setMood] = useState("all");
    const [playingUrl, setPlayingUrl] = useState("");
    const [uploading, setUploading] = useState(false);
    const audioRef = useRef(null);

    const stopPlayback = () => {
        if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current = null;
        }
        setPlayingUrl("");
    };

    useEffect(() => {
        return () => {
            if (audioRef.current) {
                audioRef.current.pause();
                audioRef.current = null;
            }
        };
    }, []);

    const filteredTracks = useMemo(() => {
        if (mood === "all") return reelMusicLibrary;
        return reelMusicLibrary.filter((track) => track.style === mood);
    }, [mood]);

    const isCustomUploaded = Boolean(
        selectedUrl && !reelMusicLibrary.some((track) => track.url === selectedUrl)
    );

    const togglePreview = (url) => {
        if (!url) return;
        if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current = null;
        }
        if (playingUrl === url) {
            setPlayingUrl("");
            return;
        }
        const audio = new Audio(url);
        audio.onended = () => setPlayingUrl("");
        audio.play().catch(() => {
            onFeedback?.({ type: "error", text: "Could not play audio preview in this browser." });
            setPlayingUrl("");
        });
        audioRef.current = audio;
        setPlayingUrl(url);
    };

    const handleUploadAudio = async (event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        setUploading(true);
        onFeedback?.({ type: "", text: "" });
        try {
            const token = await getAuthToken();
            const formData = new FormData();
            formData.append("file", file);
            const response = await fetch("/api/reels/upload-audio", {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` },
                body: formData,
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok || !result.url) {
                onFeedback?.({ type: "error", text: result.error || "Could not upload music file." });
                return;
            }
            stopPlayback();
            const cleanName = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim() || "Custom Music";
            onChange({ url: result.url, name: cleanName });
            onFeedback?.({ type: "success", text: `Custom music "${cleanName}" uploaded and selected.` });
        } finally {
            setUploading(false);
        }
    };

    return (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <p className="flex items-center gap-1.5 text-sm font-bold text-[var(--ink)]">
                        <Music className="h-4 w-4 text-[var(--accent)]" />
                        {label}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--mid)]">{helper}</p>
                </div>

                <label className="btn-secondary btn-sm cursor-pointer rounded-full">
                    {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                    {uploading ? "Uploading..." : "Upload Own Music"}
                    <input
                        type="file"
                        accept="audio/mpeg,audio/mp3,audio/mp4,audio/aac,audio/wav,audio/ogg,audio/*"
                        className="sr-only"
                        disabled={uploading}
                        onChange={handleUploadAudio}
                    />
                </label>
            </div>

            {/* Active selection summary */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--white)] px-3.5 py-2.5">
                <div className="flex min-w-0 items-center gap-2 text-xs font-bold text-[var(--ink)]">
                    {selectedUrl ? (
                        <Volume2 className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                    ) : (
                        <VolumeX className="h-4 w-4 shrink-0 text-[var(--muted)]" />
                    )}
                    <span className="truncate">
                        {selectedUrl
                            ? `Selected: ${selectedName || "Custom Music"}${isCustomUploaded ? " (Uploaded)" : ""}`
                            : "No music selected (Silent)"}
                    </span>
                </div>
                <div className="flex items-center gap-2">
                    {selectedUrl ? (
                        <button
                            type="button"
                            onClick={() => togglePreview(selectedUrl)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[var(--accent-light)] px-2.5 py-1 text-[11px] font-bold text-[var(--accent)]"
                        >
                            {playingUrl === selectedUrl ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                            {playingUrl === selectedUrl ? "Pause" : "Preview"}
                        </button>
                    ) : null}
                    {selectedUrl ? (
                        <button
                            type="button"
                            onClick={() => {
                                stopPlayback();
                                onChange({ url: "", name: "" });
                            }}
                            className="cursor-pointer rounded-full px-2 py-1 text-[11px] font-bold text-[var(--mid)] hover:bg-[var(--surface)] hover:text-[var(--ink)]"
                        >
                            Remove
                        </button>
                    ) : null}
                </div>
            </div>

            {/* Mood filter pills */}
            <div className="mt-3 flex flex-wrap gap-1.5">
                {moodTabs.map((tab) => (
                    <button
                        key={tab.id}
                        type="button"
                        onClick={() => setMood(tab.id)}
                        className={`cursor-pointer rounded-full px-3 py-1 text-xs font-bold transition ${
                            mood === tab.id
                                ? "bg-[var(--ink)] text-[var(--white)] shadow-sm"
                                : "border border-[var(--border)] bg-[var(--white)] text-[var(--mid)] hover:text-[var(--ink)]"
                        }`}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>

            {/* Track list */}
            <div className="mt-3 grid max-h-64 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                <button
                    type="button"
                    onClick={() => {
                        stopPlayback();
                        onChange({ url: "", name: "" });
                    }}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-2.5 text-left transition ${
                        !selectedUrl
                            ? "border-[var(--accent)] bg-[var(--accent-light)] shadow-sm"
                            : "border-[var(--border)] bg-[var(--white)] hover:border-blue-300"
                    }`}
                >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--mid)]">
                        <VolumeX className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                        <span className="block text-xs font-bold text-[var(--ink)]">No Music</span>
                        <span className="block text-[11px] text-[var(--mid)]">Keep silent / original audio</span>
                    </span>
                </button>

                {filteredTracks.map((track) => {
                    const active = selectedUrl === track.url;
                    const playing = playingUrl === track.url;
                    return (
                        <div
                            key={track.id}
                            className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 transition ${
                                active
                                    ? "border-[var(--accent)] bg-[var(--accent-light)] shadow-sm"
                                    : "border-[var(--border)] bg-[var(--white)] hover:border-blue-300"
                            }`}
                        >
                            <button
                                type="button"
                                onClick={() => onChange({ url: track.url, name: track.name })}
                                className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                            >
                                <span
                                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                                        active ? "bg-[var(--accent)] text-white" : "bg-[var(--surface)] text-[var(--accent)]"
                                    }`}
                                >
                                    {active ? <Check className="h-4 w-4" /> : <Music className="h-3.5 w-3.5" />}
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="flex items-center gap-1.5">
                                        <span className="truncate text-xs font-bold text-[var(--ink)]">{track.name}</span>
                                        {track.duration ? (
                                            <span className="shrink-0 text-[10px] font-semibold text-[var(--muted)]">{track.duration}</span>
                                        ) : null}
                                    </span>
                                    <span className="block truncate text-[11px] text-[var(--mid)]">{track.mood}</span>
                                </span>
                            </button>

                            <button
                                type="button"
                                onClick={() => togglePreview(track.url)}
                                className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition ${
                                    playing
                                        ? "bg-[var(--accent)] text-white shadow"
                                        : "bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--accent)] hover:text-white"
                                }`}
                                aria-label={playing ? `Pause ${track.name}` : `Play ${track.name}`}
                            >
                                {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                            </button>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
