import type { PlaybackAction } from "../api/listeningRoom";

interface PlaybackControlsProps {
    playing: boolean;
    disabled: boolean;
    onCommand: (action: PlaybackAction) => void;
}

export function PlaybackControls({
    playing,
    disabled,
    onCommand,
}: PlaybackControlsProps) {
    return (
        <div className="playback-controls" role="group" aria-label="Spotify playback controls">
            <button
                type="button"
                disabled={disabled}
                onClick={() => onCommand({ type: "previous" })}
            >
                Previous
            </button>
            <button
                type="button"
                disabled={disabled}
                onClick={() => onCommand({ type: playing ? "pause" : "play" })}
            >
                {playing ? "Pause" : "Play"}
            </button>
            <button
                type="button"
                disabled={disabled}
                onClick={() => onCommand({ type: "next" })}
            >
                Next
            </button>
        </div>
    );
}
