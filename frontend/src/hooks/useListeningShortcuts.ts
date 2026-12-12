import { useEffect, useRef } from "react";

import type { NowPlaying, PlaybackAction } from "../api/listeningRoom";

export function useListeningShortcuts(
    playback: NowPlaying | null,
    enabled: boolean,
    onCommand: (action: PlaybackAction) => void,
    onRewind: () => void,
) {
    const previousVolume = useRef(50);

    useEffect(() => {
        function handleKey(event: KeyboardEvent) {
            if (
                event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey ||
                event.metaKey || event.isComposing ||
                (event.target instanceof Element &&
                    event.target.closest("input:not([type=range]), select, textarea, [contenteditable]"))
            ) {
                return;
            }

            const key = event.key.toLowerCase();
            if (key === "f") {
                const button = document.querySelector<HTMLButtonElement>(
                    document.querySelector(".cover-dialog[open]") ? ".cover-close" : ".cover-trigger",
                );
                button?.click();
                return;
            }
            if (!enabled || !playback) {
                return;
            }

            const playing = playback.status === "playing" || playback.status === "interlude";
            const disallowed = playback.disallowed ?? [];
            if (key === "k" && !disallowed.includes(playing ? "pausing" : "resuming")) {
                onCommand({ type: playing ? "pause" : "play" });
            } else if (key === "j") {
                onRewind();
            } else if (key === "l" && !disallowed.includes("skipping_next")) {
                onCommand({ type: "next" });
            } else if (playback.volume_percent != null && ["+", "-", "m"].includes(key)) {
                const level = playback.volume_percent;
                if (key === "m" && level > 0) {
                    previousVolume.current = level;
                }

                const next = key === "m" ? (level ? 0 : previousVolume.current) : (
                    Math.max(0, Math.min(100, level + (key === "+" ? 5 : -5)))
                );
                onCommand({ type: "volume", percent: next });
            }
        }

        window.addEventListener("keydown", handleKey);
        return () => window.removeEventListener("keydown", handleKey);
    }, [playback, enabled, onCommand, onRewind]);
}
