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
        const pending = key.split(",").filter((id) => !cached.has(id));

        async function load() {
            while (pending.length && !controller.signal.aborted) {
                const id = pending.shift()!;
                try {
                    const credits = await loadSongArtists(id, controller.signal);
                    if (controller.signal.aborted) return;
                    cached.set(id, credits);
                    redraw((count) => count + 1);
                } catch {
                    // Unavailable credits leave the source title usable.
                }
            }
        }

        void load();
        void load();
        return () => controller.abort();
    }, [key]);

    return cached;
}
