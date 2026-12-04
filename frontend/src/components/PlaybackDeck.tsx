import type { ReactNode } from "react";

import type { NowPlaying } from "../api/listeningRoom";
import { usePlaybackPosition } from "../hooks/usePlaybackPosition";
import { formatPlaybackTime } from "../utils/playbackTime";

import { PlaybackRange } from "./PlaybackRange";

import "./playbackDeck.css";

interface PlaybackDeckProps {
    playback: NowPlaying | null;
    observedAt: number;
    disabled: boolean;
    options?: ReactNode;
    onSeek: (positionMs: number) => void;
    onVolume: (percent: number) => void;
    children: ReactNode;
}

function formatVolume(percent: number): string {
    return `${percent}%`;
}

export function PlaybackDeck({
    playback,
    observedAt,
    disabled,
    options,
    onSeek,
    onVolume,
    children,
}: PlaybackDeckProps) {
    const duration = playback?.duration_ms ?? null;
    const position = usePlaybackPosition(
        playback?.progress_ms ?? null,
        duration,
        observedAt,
        playback?.mode === "spotify" && playback.status === "playing",
    );
    const volume = playback?.volume_percent ?? null;
    const hasTimeline = duration !== null && duration > 0 && position !== null;

    if (!hasTimeline && volume === null && !children && !options) {
        return null;
    }

    return (
        <div className="playback-deck">
            {hasTimeline && (
                <PlaybackRange
                    key={playback?.track?.spotify_url ?? playback?.track?.title}
                    label="Playback position"
                    variant="timeline"
                    value={Math.floor(position / 1000)}
                    maximum={Math.floor(duration / 1000)}
                    formatValue={(seconds) => formatPlaybackTime(seconds * 1000)}
                    endLabel={formatPlaybackTime(duration)}
                    disabled={disabled || playback?.disallowed?.includes("seeking") === true}
                    onCommit={(seconds) => onSeek(Math.min(duration - 1, seconds * 1000))}
                />
            )}
            {(options || children || volume !== null) && (
                <div className="playback-deck-actions">
                    {options}
                    {children}
                    {volume !== null && (
                        <PlaybackRange
                            label="Volume"
                            variant="volume"
                            value={volume}
                            maximum={100}
                            formatValue={formatVolume}
                            disabled={disabled}
                            onCommit={onVolume}
                        />
                    )}
                </div>
            )}
        </div>
    );
}
