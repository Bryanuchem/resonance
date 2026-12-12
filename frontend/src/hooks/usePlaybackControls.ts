import { useEffect, useRef, useState } from "react";

import {
    sendPlaybackCommand,
    type NowPlaying,
    type PlaybackAction,
} from "../api/listeningRoom";
import { confirmsPlaybackChange } from "../utils/playbackConfirmation";

const confirmationMs = 4500;

interface PendingChange {
    action: PlaybackAction;
    track: NowPlaying["track"];
    position: number | null;
    issuedAt: number;
    expiresAt?: number;
}

function changeKey(action: PlaybackAction) {
    return action.type === "play" || action.type === "pause" ? "status" : action.type;
}

function sameTrack(expected: NowPlaying["track"], actual: NowPlaying["track"]) {
    return expected?.title === actual?.title && expected?.spotify_url === actual?.spotify_url;
}

export function usePlaybackControls(
    playback: NowPlaying | null,
    observedAt: number,
    positionAt: number,
    onUpdate: (action: PlaybackAction) => void,
) {
    const inFlight = useRef<PendingChange | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [changes, setChanges] = useState<PendingChange[]>([]);

    useEffect(() => {
        if (playback?.mode !== "spotify") {
            // A command finishing after a source switch must not refresh the demo.
            inFlight.current = null;
            setBusy(false);
            setError(null);
            setChanges((current) => current.length ? [] : current);
            return;
        }

        setChanges((current) => {
            const remaining = current.filter((change) =>
                (change.action.type === "volume" || sameTrack(change.track, playback.track)) &&
                !confirmsPlaybackChange(change.action, change.issuedAt, playback, observedAt),
            );
            return remaining.length === current.length ? current : remaining;
        });
    }, [playback, observedAt]);

    useEffect(() => {
        const deadlines = changes.flatMap(({ expiresAt }) => expiresAt === undefined ? [] : [expiresAt]);
        if (!deadlines.length) {
            return;
        }

        const timer = window.setTimeout(() => {
            const now = performance.now();
            setChanges((current) => current.filter(({ expiresAt }) =>
                expiresAt === undefined || expiresAt > now,
            ));
        }, Math.max(0, Math.min(...deadlines) - performance.now()));
        return () => window.clearTimeout(timer);
    }, [changes]);

    let displayed = playback;
    let displayedAt = positionAt;
    if (displayed?.mode === "spotify") {
        for (const change of changes) {
            const { action } = change;
            if (action.type === "volume") {
                displayed = { ...displayed, volume_percent: action.percent };
            } else if (sameTrack(change.track, displayed.track)) {
                if (action.type === "repeat") {
                    displayed = { ...displayed, repeat: action.state };
                } else if (action.type === "shuffle") {
                    displayed = { ...displayed, shuffle: action.state };
                } else if (action.type === "seek") {
                    displayed = { ...displayed, progress_ms: action.positionMs };
                    displayedAt = change.issuedAt;
                } else if ((action.type === "play" || action.type === "pause") && displayed.track) {
                    displayed = {
                        ...displayed,
                        status: action.type === "play" ? "playing" : "paused",
                        progress_ms: change.position,
                    };
                    displayedAt = change.issuedAt;
                }
            }
        }
    }

    async function run(action: PlaybackAction) {
        if (inFlight.current) {
            return false;
        }

        setBusy(true);
        setError(null);

        const issuedAt = performance.now();
        const progress = displayed?.progress_ms;
        const position = progress == null ? null : Math.min(
            displayed?.duration_ms ?? Infinity,
            progress + (displayed?.status === "playing" ? Math.max(0, issuedAt - displayedAt) : 0),
        );
        const change = { action, track: displayed?.track ?? null, position, issuedAt };
        inFlight.current = change;
        if (action.type !== "next" && action.type !== "previous" && action.type !== "queue") {
            setChanges((current) => [
                ...current.filter((item) => changeKey(item.action) !== changeKey(action)),
                change,
            ]);
        }

        try {
            await sendPlaybackCommand(action);
            if (inFlight.current !== change) return false;
            const expiresAt = performance.now() + confirmationMs;
            setChanges((current) => current.map((item) =>
                item === change ? { ...item, expiresAt } : item,
            ));
            return true;
        } catch (error) {
            if (inFlight.current !== change) return false;
            setChanges((current) => current.filter((item) => item !== change));
            setError(error instanceof Error ? error.message : "Could not contact Spotify.");
            return false;
        } finally {
            if (inFlight.current === change) {
                inFlight.current = null;
                setBusy(false);
                onUpdate(action);
            }
        }
    }

    return { busy, error, run, playback: displayed, observedAt: displayedAt };
}
