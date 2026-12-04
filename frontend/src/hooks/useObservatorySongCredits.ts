import { useEffect, useState } from "react";

import { loadSongArtists, type ArtistPerformance } from "../api/observatory";

const spotifyTrack = /^[A-Za-z0-9]{22}$/;
const cached = new Map<string, string[]>();

export function useObservatorySongCredits(artists: ArtistPerformance[], enabled: boolean) {
    const key = enabled ? [...new Set(artists.flatMap((artist) => [
        ...artist.songs,
        ...(artist.years ?? []).flatMap((year) => year.songs.slice(0, 5)),
    ]).map(({ id }) => id).filter((id) => spotifyTrack.test(id)))].sort().join(",") : "";
    const [, redraw] = useState(0);

    useEffect(() => {
        if (!key) return;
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
                        cached.set(id, credits);
                        redraw((count) => count + 1);
                    }
                } catch {
                    // Unavailable credits leave the source title usable.
                }
            }
            active--;
        }

        const observer = new IntersectionObserver((entries) => {
            for (const entry of entries) {
                if (!entry.isIntersecting) continue;
                observer.unobserve(entry.target);
                const id = entry.target.getAttribute("data-observatory-song-id");
                if (id && eligible.has(id) && !queued.has(id) && !cached.has(id)) {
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

    return cached;
}
