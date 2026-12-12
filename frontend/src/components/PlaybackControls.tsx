import type { PlaybackAction } from "../api/listeningRoom";

import { PlayerIcon } from "./PlayerIcon";

interface PlaybackControlsProps {
    demo: boolean;
    playing: boolean;
    disabled: boolean;
    disallowed: string[];
    canRewind: boolean;
    onRewind: () => void;
    onCommand: (action: PlaybackAction) => void;
}

export function PlaybackControls({
    demo,
    playing,
    disabled,
    disallowed,
    canRewind,
    onRewind,
    onCommand,
}: PlaybackControlsProps) {
    return (
        <div
            className="playback-controls"
            role="group"
            aria-label={demo ? "Demo playback controls" : "Spotify playback controls"}
        >
            <button
                type="button"
                aria-label="Previous"
                title="Restart track. Press twice quickly for previous."
                disabled={disabled || !canRewind}
                onClick={onRewind}
            >
                <PlayerIcon name="previous" />
            </button>
            <button
                type="button"
                className="playback-primary"
                aria-label={playing ? "Pause" : "Play"}
                title={playing ? "Pause" : "Play"}
                disabled={disabled || disallowed.includes(playing ? "pausing" : "resuming")}
                onClick={() => onCommand({ type: playing ? "pause" : "play" })}
            >
                <PlayerIcon name={playing ? "pause" : "play"} />
            </button>
            <button
                type="button"
                aria-label="Next"
                title="Next"
                disabled={disabled || disallowed.includes("skipping_next")}
                onClick={() => onCommand({ type: "next" })}
            >
                <PlayerIcon name="next" />
            </button>
        </div>
    );
}
