import { useEffect, useRef, useState } from "react";

import { loadSongArtists, type ArtistPerformance } from "../api/observatory";

const spotifyTrack = /^[A-Za-z0-9]{22}$/;

export function useObservatorySongCredits(artists: ArtistPerformance[], enabled: boolean) {
    const cache = useRef(new Map<string, string[]>());
    const [unavailable, setUnavailable] = useState<Set<string>>(new Set());
    const key = enabled ? [...new Set(artists.flatMap((artist) => [
        ...artist.songs,
        ...(artist.years ?? []).flatMap((year) => year.songs.slice(0, 5)),
    ]).map(({ id }) => id).filter((id) => spotifyTrack.test(id)))].sort().join(",") : "";
    const [, redraw] = useState(0);

    useEffect(() => {
        if (!key) return;
        setUnavailable(new Set());
        const controller = new AbortController();
        const eligible = new Set(key.split(","));
        const queued = new Set<string>();
        const pending: string[] = [];
        let active = 0;

        async function load() {
            active++;
            while (pending.length && !controller.signal.aborted) {
                const id = pending.shift()!;
                try {
                    const credits = await loadSongArtists(id, controller.signal);
                    if (controller.signal.aborted) break;
                    if (credits.length) {
                        cache.current.set(id, credits);
                        redraw((count) => count + 1);
                    } else {
                        setUnavailable((previous) => new Set(previous).add(id));
                    }
                } catch {
                    if (!controller.signal.aborted) {
                        setUnavailable((previous) => new Set(previous).add(id));
                    }
                }
            }
            active--;
        }

        const observer = new IntersectionObserver((entries) => {
            for (const entry of entries) {
                if (!entry.isIntersecting) continue;
                observer.unobserve(entry.target);
                const id = entry.target.getAttribute("data-observatory-song-id");
                if (id && eligible.has(id) && !queued.has(id) && !cache.current.has(id)) {
                    queued.add(id);
                    pending.push(id);
                }
            }
            while (active < 2 && pending.length) void load();
        }, { rootMargin: "300px" });

        for (const row of document.querySelectorAll(".observatory [data-observatory-song-id]")) {
            observer.observe(row);
        }
        return () => {
            controller.abort();
            observer.disconnect();
        };
    }, [key]);

    const credits = new Map<string, string[]>();
    for (const id of key.split(",")) {
        const names = cache.current.get(id);
        if (names) credits.set(id, names);
        else if (unavailable.has(id)) credits.set(id, []);
    }
    return credits;
}
