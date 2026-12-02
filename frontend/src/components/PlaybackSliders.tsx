import type { NowPlaying } from "../api/listeningRoom";
import { usePlaybackPosition } from "../hooks/usePlaybackPosition";
import { formatPlaybackTime } from "../utils/playbackTime";

import { PlaybackRange } from "./PlaybackRange";

interface PlaybackSlidersProps {
    playback: NowPlaying;
    observedAt: number;
    disabled: boolean;
    onSeek: (positionMs: number) => void;
    onVolume: (percent: number) => void;
}

function formatVolume(percent: number): string {
    return `${percent}%`;
}

export function PlaybackSliders({
    playback,
    observedAt,
    disabled,
    onSeek,
    onVolume,
}: PlaybackSlidersProps) {
    const duration = playback.duration_ms ?? null;
    const position = usePlaybackPosition(
        playback.progress_ms ?? null,
        duration,
        observedAt,
        playback.mode === "spotify" && playback.status === "playing",
    );
    const volume = playback.volume_percent ?? null;
    const hasTimeline = duration !== null && duration > 0 && position !== null;

    if (!hasTimeline && volume === null) {
        return null;
    }

    return (
        <div className="playback-sliders">
            {hasTimeline && (
                <PlaybackRange
                    key={playback.track?.spotify_url ?? playback.track?.title}
                    label="Playback position"
                    value={Math.floor(position / 1000)}
                    maximum={Math.floor(duration / 1000)}
                    formatValue={(seconds) => formatPlaybackTime(seconds * 1000)}
                    endLabel={formatPlaybackTime(duration)}
                    disabled={disabled}
                    onCommit={(seconds) => onSeek(Math.min(duration - 1, seconds * 1000))}
                />
            )}
            {volume !== null && (
                <PlaybackRange
                    label="Volume"
                    value={volume}
                    maximum={100}
                    formatValue={formatVolume}
                    disabled={disabled}
                    onCommit={onVolume}
                />
            )}
        </div>
    );
}
