import type { ReactNode } from "react";

import type { NowPlaying, PlaybackAction, RepeatMode } from "../api/listeningRoom";

interface PlaybackOptionsProps {
    playback: NowPlaying;
    disabled: boolean;
    onCommand: (action: PlaybackAction) => void;
    children?: ReactNode;
}

export function PlaybackOptions({ playback, disabled, onCommand, children }: PlaybackOptionsProps) {
    const disallowed = playback.disallowed ?? [];
    const repeatModes: RepeatMode[] = ["off", "context", "track"];
    const available = repeatModes.filter((mode) =>
        mode === "off" || !disallowed.includes(`toggling_repeat_${mode}`),
    );
    const repeat = playback.repeat ?? "off";
    const nextRepeat = available[(available.indexOf(repeat) + 1) % available.length];
    const repeatLabel = { off: "Off", context: "All", track: "One" }[repeat];
    return (
        <div className="playback-options" role="group" aria-label="Playback settings">
            {playback.shuffle != null && (
                <button
                    type="button"
                    aria-label="Shuffle"
                    title="Shuffle"
                    aria-pressed={playback.shuffle}
                    disabled={disabled || disallowed.includes("toggling_shuffle")}
                    onClick={() => onCommand({ type: "shuffle", state: !playback.shuffle })}
                >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M3 6h2c5 0 9 12 14 12h2m-4-4 4 4-4 4M3 18h2c1.5 0 3-1.2 4.5-3M14 9c1.7-2 3.3-3 5-3h2m-4-4 4 4-4 4" />
                    </svg>
                </button>
            )}
            {playback.repeat && (
                <button
                    type="button"
                    aria-label={`Repeat: ${repeatLabel}`}
                    title={`Repeat: ${repeatLabel}`}
                    aria-pressed={repeat !== "off"}
                    disabled={disabled || (available.length === 1 && repeat === "off")}
                    onClick={() => onCommand({ type: "repeat", state: nextRepeat })}
                >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="m17 2 4 4-4 4M21 6H7a4 4 0 0 0-4 4m4 12-4-4 4-4m-4 4h14a4 4 0 0 0 4-4" />
                        {repeat === "track" && <path d="m10 10 2-1v6" />}
                    </svg>
                </button>
            )}
            {children}
        </div>
    );
}
