import type { NowPlaying, PlaybackAction, RepeatMode } from "../api/listeningRoom";

interface PlaybackOptionsProps {
    playback: NowPlaying;
    disabled: boolean;
    onCommand: (action: PlaybackAction) => void;
}

export function PlaybackOptions({ playback, disabled, onCommand }: PlaybackOptionsProps) {
    const disallowed = playback.disallowed ?? [];
    const repeatModes: RepeatMode[] = ["off", "context", "track"];
    const available = repeatModes.filter((mode) =>
        mode === "off" || !disallowed.includes(`toggling_repeat_${mode}`),
    );
    const repeat = playback.repeat ?? "off";
    const nextRepeat = available[(available.indexOf(repeat) + 1) % available.length];
    const repeatLabel = { off: "Off", context: "All", track: "One" }[repeat];
    return (
        <div className="playback-options" aria-label="Playback settings">
            {playback.shuffle != null && (
                <button
                    type="button"
                    aria-pressed={playback.shuffle}
                    disabled={disabled || disallowed.includes("toggling_shuffle")}
                    onClick={() => onCommand({ type: "shuffle", state: !playback.shuffle })}
                >
                    <span aria-hidden="true">⤨</span> Shuffle
                </button>
            )}
            {playback.repeat && (
                <button
                    type="button"
                    aria-label={`Repeat: ${repeatLabel}`}
                    aria-pressed={repeat !== "off"}
                    disabled={disabled || (available.length === 1 && repeat === "off")}
                    onClick={() => onCommand({ type: "repeat", state: nextRepeat })}
                >
                    <span aria-hidden="true">↻</span> Repeat <small>{repeatLabel}</small>
                </button>
            )}
        </div>
    );
}
