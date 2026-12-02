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
    positionAt?: number;
    lastTrack?: Track | null;
}

export function useNowPlaying(mode: ListeningMode) {
    const [request, setRequest] = useState<PlaybackRequest | null>(null);
    const [refreshRequest, setRefreshRequest] = useState({
        keepPlayback: false,
        reconcileResume: false,
    });

    useEffect(() => {
        const controller = new AbortController();
        let refreshTimer: number | undefined;
        let confirmationReads = refreshRequest.keepPlayback ? 3 : 0;

        async function loadPlayback() {
            let refreshDelay = confirmationReads > 0 ? commandRefreshMs : spotifyRefreshMs;
            confirmationReads -= 1;

            try {
                const playback = await fetchNowPlaying(
                    mode, controller.signal, refreshRequest.reconcileResume && confirmationReads >= 0,
                );
                const retryAfter = playback.retry_after_seconds;
                const remaining = (playback.duration_ms ?? 0) - (playback.progress_ms ?? 0);
                if (playback.status === "interlude") {
                    refreshDelay = Math.min(refreshDelay, 2000);
                } else if (playback.status === "playing" && playback.duration_ms != null) {
                    refreshDelay = Math.min(refreshDelay, Math.max(1500, remaining));
                }

                if (typeof retryAfter === "number" && Number.isFinite(retryAfter)) {
                    refreshDelay = Math.max(refreshDelay, retryAfter * 1000);
                }

                if (!controller.signal.aborted) {
                    const observedAt = performance.now();
                    setRequest((previous) => {
                        const last = previous?.playback;
                        const repeatPosition = playback.status === "playing" && last?.status === "playing" &&
                            playback.track?.spotify_url === last.track?.spotify_url &&
                            playback.track?.title === last.track?.title &&
                            playback.progress_ms === last.progress_ms;
                        return {
                            mode,
                            playback,
                            error: null,
                            observedAt,
                            positionAt: repeatPosition ? previous?.positionAt ?? observedAt : observedAt,
                            lastTrack: playback.track ?? (
                                playback.status === "interlude" && previous?.mode === mode
                                    ? previous.lastTrack
                                    : null
                            ),
                        };
                    });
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

    function refresh(keepPlayback = false, reconcileResume = false) {
        if (!keepPlayback) {
            setRequest(null);
        }

        setRefreshRequest({ keepPlayback, reconcileResume });
    }

    return {
        playback: current?.playback ?? null,
        lastTrack: current?.lastTrack ?? null,
        error: current?.error ?? null,
        loading: current === null,
        observedAt: current?.observedAt ?? 0,
        positionAt: current?.positionAt ?? 0,
        refresh,
    };
}
