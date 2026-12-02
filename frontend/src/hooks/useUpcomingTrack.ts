import { useEffect, useState } from "react";

import { fetchUpcomingTrack, type NowPlaying, type Track } from "../api/listeningRoom";

export function useUpcomingTrack(playback: NowPlaying | null, enabled = true): Track | null {
    const [upcoming, setUpcoming] = useState<Track | null>(null);
    const track = playback?.mode === "spotify" ? playback.track : null;
    const queuedTrackKey = track?.spotify_url ?? (
        playback?.status === "interlude" ? "interlude" : null
    );
    const queueKey = enabled ? queuedTrackKey : null;

    useEffect(() => {
        if (!queueKey) {
            setUpcoming(null);
            return;
        }

        const controller = new AbortController();
        void fetchUpcomingTrack(controller.signal).then((next) => {
            if (controller.signal.aborted) {
                return;
            }

            setUpcoming(next);
            if (next?.artwork_url) {
                const artwork = new Image();
                artwork.referrerPolicy = "no-referrer";
                artwork.src = next.artwork_url;
            }
        }).catch(() => {});

        return () => controller.abort();
    }, [queueKey]);

    return upcoming;
}
