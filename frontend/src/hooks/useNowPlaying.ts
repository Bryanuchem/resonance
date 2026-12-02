import { useEffect, useState } from "react";

import {
    fetchNowPlaying,
    type ListeningMode,
    type NowPlaying,
    type Track,
} from "../api/listeningRoom";

const spotifyRefreshMs = 10_000;
const commandRefreshMs = 1_000;

interface PlaybackRequest {
    mode: ListeningMode;
    playback: NowPlaying | null;
    error: string | null;
    observedAt: number;
    lastTrack?: Track | null;
}

export function useNowPlaying(mode: ListeningMode) {
    const [request, setRequest] = useState<PlaybackRequest | null>(null);
    const [refreshRequest, setRefreshRequest] = useState({ keepPlayback: false });

    useEffect(() => {
        const controller = new AbortController();
        let refreshTimer: number | undefined;
        let confirmationReads = refreshRequest.keepPlayback ? 3 : 0;

        async function loadPlayback() {
            let refreshDelay = confirmationReads > 0 ? commandRefreshMs : spotifyRefreshMs;
            confirmationReads -= 1;

            try {
                const playback = await fetchNowPlaying(mode, controller.signal);
                const retryAfter = playback.retry_after_seconds;
                const remaining = (playback.duration_ms ?? 0) - (playback.progress_ms ?? 0);
                if (playback.status === "interlude") {
                    refreshDelay = Math.min(refreshDelay, 2000);
                } else if (playback.status === "playing" && remaining > 0) {
                    refreshDelay = Math.min(refreshDelay, Math.max(1500, remaining));
                }

                if (typeof retryAfter === "number" && Number.isFinite(retryAfter)) {
                    refreshDelay = Math.max(refreshDelay, retryAfter * 1000);
                }

                if (!controller.signal.aborted) {
                    const observedAt = performance.now();
                    setRequest((previous) => ({
                        mode,
                        playback,
                        error: null,
                        observedAt,
                        lastTrack: playback.track ?? (
                            playback.status === "interlude" && previous?.mode === mode
                                ? previous.lastTrack
                                : null
                        ),
                    }));
                }
            } catch {
                if (!controller.signal.aborted) {
                    setRequest({
                        mode,
                        playback: null,
                        error: "The Listening Room is unavailable. Try again in a moment.",
                        observedAt: performance.now(),
                    });
                }
            } finally {
                if (mode === "spotify" && !controller.signal.aborted) {
                    refreshTimer = window.setTimeout(loadPlayback, refreshDelay);
                }
            }
        }

        void loadPlayback();

        return () => {
            controller.abort();
            window.clearTimeout(refreshTimer);
        };
    }, [mode, refreshRequest]);

    const current = request?.mode === mode ? request : null;

    function refresh(keepPlayback = false) {
        if (!keepPlayback) {
            setRequest(null);
        }

        setRefreshRequest({ keepPlayback });
    }

    return {
        playback: current?.playback ?? null,
        lastTrack: current?.lastTrack ?? null,
        error: current?.error ?? null,
        loading: current === null,
        observedAt: current?.observedAt ?? 0,
        refresh,
    };
}
