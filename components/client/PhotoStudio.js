"use client";

import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Download, ImagePlus, Send, X } from "lucide-react";
import { AuthGate } from "../AuthGate";
import { DashboardShell } from "../DashboardShell";
import { supabase } from "../../app/lib/supabase";

async function prepare(file, story) {
    if (file.size > 25 * 1024 * 1024) throw new Error("Choose images under 25 MB.");
    const url = URL.createObjectURL(file);
    try {
        const image = new Image();
        image.src = url;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = 720;
        canvas.height = story ? 1280 : 900;
        const context = canvas.getContext("2d");
        const scale = Math.min(canvas.width / image.width, canvas.height / image.height);
        const width = image.width * scale;
        const height = image.height * scale;
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
        return canvas.toDataURL("image/jpeg", 0.68);
    } finally {
        URL.revokeObjectURL(url);
    }
}

export function PhotoStudio({ format }) {
    const story = format === "story";
    const limit = story ? 1 : 8;
    const [photos, setPhotos] = useState([]);
    const [caption, setCaption] = useState("");
    const [channel, setChannel] = useState("instagram");
    const [busy, setBusy] = useState("");
    const [message, setMessage] = useState("");
    const [finished, setFinished] = useState(false);
    const attempt = useRef(null);
    const pending = useRef(false);

    async function select(event) {
        const files = Array.from(event.target.files || []);
        event.target.value = "";
        if (!files.length || pending.current) return;
        if (files.length > limit - photos.length) return setMessage(`Choose up to ${limit - photos.length} more photos.`);
        setBusy("Preparing photos");
        try {
            const additions = await Promise.all(files.map(async (file) => ({ id: crypto.randomUUID(), url: await prepare(file, story) })));
            setPhotos((current) => [...current, ...additions]);
            setMessage("");
        } catch (error) {
            setMessage(error.message || "Could not open these photos.");
        } finally {
            setBusy("");
        }
    }

    function move(index, direction) {
        setPhotos((current) => {
            const next = [...current];
            [next[index], next[index + direction]] = [next[index + direction], next[index]];
            return next;
        });
    }

    async function publish() {
        if (pending.current || finished) return;
        pending.current = true;
        setBusy("Publishing");
        setMessage("");
        try {
            const { data } = await supabase.auth.getSession();
            if (!data.session) throw new Error("Sign in again before publishing.");
            attempt.current ||= crypto.randomUUID();
            const response = await fetch("/api/studio/publish", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session.access_token}` },
                body: JSON.stringify({ format, channel, caption, attemptId: attempt.current, photos: photos.map(({ url }) => url) }),
            });
            const result = await response.json();
            if (!response.ok) {
                if (response.status === 409 || response.status >= 500) setFinished(true);
                throw new Error(result.error || "Could not publish.");
            }
            setFinished(true);
            setMessage(`Published to ${channel === "instagram" ? "Instagram" : "Facebook"}.`);
        } catch (error) {
            setMessage(error.message);
            if (error instanceof TypeError && attempt.current) {
                setFinished(true);
                setMessage("Publication could not be confirmed. Check your social account before trying again.");
            }
        } finally {
            pending.current = false;
            setBusy("");
        }
    }

    return <AuthGate allowedRoles="client">
        <DashboardShell role="client" title={story ? "Story Studio" : "Carousel Studio"}>
            <section className="grid gap-4 text-slate-950">
                <fieldset disabled={Boolean(busy) || finished} className="grid min-w-0 gap-4">
                    <legend className="mb-3 text-lg font-bold">{story ? "Choose a photo" : "Choose 2 to 8 photos"}</legend>
                    {photos.length < limit && <label className="btn-primary w-fit cursor-pointer focus-within:outline-2">
                        <ImagePlus size={18} /> Add {story ? "photo" : "photos"}
                        <input type="file" className="sr-only" accept="image/*" multiple={!story} onChange={select} />
                    </label>}
                    <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                        {photos.map((photo, index) => <li key={photo.id} className="overflow-hidden rounded-lg border border-slate-300 bg-white">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={photo.url} alt={`Slide ${index + 1}`} className={`w-full object-contain ${story ? "aspect-[9/16]" : "aspect-[4/5]"}`} />
                            <div className="flex flex-wrap justify-center border-t border-slate-200">
                                {!story && <><button className="p-3" aria-label="Move earlier" disabled={!index} onClick={() => move(index, -1)}><ArrowLeft size={16} /></button>
                                <button className="p-3" aria-label="Move later" disabled={index === photos.length - 1} onClick={() => move(index, 1)}><ArrowRight size={16} /></button></>}
                                <a className="p-3" aria-label="Download image" href={photo.url} download={`orva-${format}-${index + 1}.jpg`}><Download size={16} /></a>
                                <button className="p-3" aria-label="Remove image" onClick={() => setPhotos((current) => current.filter(({ id }) => id !== photo.id))}><X size={16} /></button>
                            </div>
                        </li>)}
                    </ol>
                    {photos.length > 0 && <>
                        {!story && <label className="grid gap-2 font-semibold">Caption<textarea className="form-field" maxLength={2200} value={caption} onChange={(event) => setCaption(event.target.value)} /></label>}
                        <label className="grid gap-2 font-semibold">Post to<select className="form-field" value={channel} onChange={(event) => setChannel(event.target.value)}>
                            <option value="instagram">Instagram</option>
                            {!story && <option value="facebook">Facebook Page</option>}
                        </select></label>
                        <button type="button" className="btn-primary w-fit" disabled={photos.length < (story ? 1 : 2)} onClick={publish}><Send size={16} /> Publish now</button>
                    </>}
                </fieldset>
                <p role="status">{busy || message}</p>
            </section>
        </DashboardShell>
    </AuthGate>;
}
