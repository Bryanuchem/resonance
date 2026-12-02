import { useEffect, useState } from "react";

import {
    fetchNowPlaying,
    type ListeningMode,
    type NowPlaying,
} from "../api/listeningRoom";

const spotifyRefreshMs = 10_000;

interface PlaybackRequest {
    mode: ListeningMode;
    playback: NowPlaying | null;
    error: string | null;
    observedAt: number;
}

export function useNowPlaying(mode: ListeningMode) {
    const [request, setRequest] = useState<PlaybackRequest | null>(null);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        let refreshTimer: number | undefined;

        async function loadPlayback() {
            let refreshDelay = spotifyRefreshMs;

            try {
                const playback = await fetchNowPlaying(mode, controller.signal);
                const retryAfter = playback.retry_after_seconds;

                if (typeof retryAfter === "number" && Number.isFinite(retryAfter)) {
                    refreshDelay = Math.max(refreshDelay, retryAfter * 1000);
                }

                if (!controller.signal.aborted) {
                    setRequest({ mode, playback, error: null, observedAt: performance.now() });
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
    }, [mode, attempt]);

    const current = request?.mode === mode ? request : null;

    function refresh(keepPlayback = false) {
        if (!keepPlayback) {
            setRequest(null);
        }

        setAttempt((previous) => previous + 1);
    }

    return {
        playback: current?.playback ?? null,
        error: current?.error ?? null,
        loading: current === null,
        observedAt: current?.observedAt ?? 0,
        refresh,
    };
}
