"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Music, Pause, Play, Upload, VolumeX } from "lucide-react";
import { reelMusicLibrary } from "../../app/lib/reels";
import { getAuthToken } from "../../app/lib/supabase";

const moodGroups = [
    { id: "trendy", label: "Trendy & Reels" },
    { id: "festive", label: "Festive & Bright" },
    { id: "luxury", label: "Luxury & Boutique" },
    { id: "soft", label: "Soft & Chill" },
];

export function MusicPicker({
    selectedUrl = "",
    selectedName = "",
    onChange,
    onFeedback,
    label = "Background Music",
    helper = "",
}) {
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

    const groupedTracks = useMemo(() => {
        return moodGroups
            .map((group) => ({
                ...group,
                tracks: reelMusicLibrary.filter((t) => t.style === group.id),
            }))
            .filter((g) => g.tracks.length > 0);
    }, []);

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

    const handleSelectChange = (event) => {
        const nextUrl = event.target.value;
        stopPlayback();
        if (!nextUrl) {
            onChange({ url: "", name: "" });
            return;
        }
        const found = reelMusicLibrary.find((t) => t.url === nextUrl);
        if (found) {
            onChange({ url: found.url, name: found.name });
        } else {
            onChange({ url: nextUrl, name: selectedName || "Custom Music" });
        }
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
            onFeedback?.({ type: "success", text: `Music "${cleanName}" uploaded and selected.` });
        } finally {
            setUploading(false);
        }
    };

    return (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 sm:p-3.5">
            <div className="mb-2 flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.08em] text-[var(--ink)]">
                    <Music className="h-3.5 w-3.5 text-[var(--accent)]" />
                    {label}
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--white)] px-2.5 py-1 text-[11px] font-bold text-[var(--ink)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]">
                    {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
                    {uploading ? "Uploading..." : "Upload MP3"}
                    <input
                        type="file"
                        accept="audio/mpeg,audio/mp3,audio/mp4,audio/aac,audio/wav,audio/ogg,audio/*"
                        className="sr-only"
                        disabled={uploading}
                        onChange={handleUploadAudio}
                    />
                </label>
            </div>

            <div className="flex items-center gap-2">
                <select
                    aria-label={label}
                    value={selectedUrl}
                    onChange={handleSelectChange}
                    className="form-field min-h-[44px] min-w-0 flex-1 py-2.5 text-sm font-bold"
                >
                    <option value="">No Music (Silent)</option>
                    {isCustomUploaded ? (
                        <option value={selectedUrl}>♪ {selectedName || "Custom Music"} (Uploaded)</option>
                    ) : null}
                    {groupedTracks.map((group) => (
                        <optgroup key={group.id} label={group.label}>
                            {group.tracks.map((track) => (
                                <option key={track.id} value={track.url}>
                                    ♪ {track.name}{track.duration ? ` (${track.duration})` : ""} · {track.mood}
                                </option>
                            ))}
                        </optgroup>
                    ))}
                </select>

                {selectedUrl ? (
                    <>
                        <button
                            type="button"
                            onClick={() => togglePreview(selectedUrl)}
                            aria-label={playingUrl === selectedUrl ? "Pause music preview" : "Play music preview"}
                            className={`flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl transition active:scale-95 ${
                                playingUrl === selectedUrl
                                    ? "bg-[var(--accent)] text-white shadow-md"
                                    : "border border-[var(--border)] bg-[var(--white)] text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                            }`}
                        >
                            {playingUrl === selectedUrl ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                stopPlayback();
                                onChange({ url: "", name: "" });
                            }}
                            aria-label="Remove music"
                            title="Remove music"
                            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--white)] text-[var(--mid)] active:scale-95 hover:text-[var(--danger)]"
                        >
                            <VolumeX className="h-4 w-4" />
                        </button>
                    </>
                ) : null}
            </div>

            {selectedUrl ? (
                <p className="mt-1.5 text-[11px] font-semibold text-[var(--mid)]">
                    {playingUrl === selectedUrl ? "Playing preview — tap pause anytime." : "Tap ▶ to preview this track before generating."}
                </p>
            ) : helper ? (
                <p className="mt-1.5 text-[11px] text-[var(--mid)]">{helper}</p>
            ) : null}
        </div>
    );
}
