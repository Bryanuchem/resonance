import { useEffect, useMemo, useState } from "react";

import type { NowPlaying } from "../api/listeningRoom";
import { createDemo, updateDemo, type DemoAction, type DemoState } from "../utils/demoPlayback.ts";

export function useDemoPlayback(playback: NowPlaying | null, observedAt: number) {
    const initial = useMemo(() => createDemo(playback, observedAt), [playback, observedAt]);
    const [changes, setChanges] = useState<DemoState | null>(null);
    const current = initial ? changes ?? initial : null;

    useEffect(() => {
        setChanges(null);
    }, [initial]);

    useEffect(() => {
        if (!current || current.playback.status !== "playing") return;
        const remaining = (current.playback.duration_ms ?? 0) - (current.playback.progress_ms ?? 0);
        const delay = Math.max(0, current.observedAt + remaining - performance.now());
        const timer = window.setTimeout(() => {
            setChanges(updateDemo(current, { type: "ended" }, performance.now()));
        }, delay);
        return () => window.clearTimeout(timer);
    }, [current]);

    function run(action: DemoAction) {
        if (!initial) return;
        const now = performance.now();
        setChanges((previous) => updateDemo(previous ?? initial, action, now));
    }

    return {
        tracks: current?.tracks ?? [],
        playback: current?.playback ?? null,
        observedAt: current?.observedAt ?? 0,
        run,
    };
}
