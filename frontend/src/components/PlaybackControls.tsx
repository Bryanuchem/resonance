import type { PlaybackAction } from "../api/listeningRoom";

import { PlayerIcon } from "./PlayerIcon";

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
                aria-label="Previous"
                title="Previous"
                disabled={disabled}
                onClick={() => onCommand({ type: "previous" })}
            >
                <PlayerIcon name="previous" />
            </button>
            <button
                type="button"
                className="playback-primary"
                aria-label={playing ? "Pause" : "Play"}
                title={playing ? "Pause" : "Play"}
                disabled={disabled}
                onClick={() => onCommand({ type: playing ? "pause" : "play" })}
            >
                <PlayerIcon name={playing ? "pause" : "play"} />
            </button>
            <button
                type="button"
                aria-label="Next"
                title="Next"
                disabled={disabled}
                onClick={() => onCommand({ type: "next" })}
            >
                <PlayerIcon name="next" />
            </button>
        </div>
    );
}
