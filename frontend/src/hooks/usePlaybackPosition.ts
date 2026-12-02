import { useEffect, useState } from "react";

export function usePlaybackPosition(
    progress: number | null,
    duration: number | null,
    observedAt: number,
    playing: boolean,
): number | null {
    const [clock, setClock] = useState(() => performance.now());

    useEffect(() => {
        if (!playing || progress === null || duration === null) {
            return;
        }

        const timer = window.setInterval(() => setClock(performance.now()), 400);
        return () => window.clearInterval(timer);
    }, [playing, progress, duration]);

    if (!playing || progress === null || duration === null) {
        return progress;
    }

    const elapsed = Math.floor(Math.max(0, clock - observedAt));
    return Math.min(duration, progress + elapsed);
}
