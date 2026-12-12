import type { NowPlaying, PlaybackAction } from "../api/listeningRoom";

export function confirmsPlaybackChange(
    action: PlaybackAction,
    issuedAt: number,
    playback: NowPlaying,
    observedAt: number,
): boolean {
    if (observedAt <= issuedAt) {
        return false;
    }

    switch (action.type) {
        case "play":
            return playback.status === "playing";
        case "pause":
            return playback.status === "paused";
        case "volume":
            return playback.volume_percent === action.percent;
        case "shuffle":
            return playback.shuffle === action.state;
        case "repeat":
            return playback.repeat === action.state;
        case "seek": {
            const elapsed = playback.status === "playing" ? observedAt - issuedAt : 0;
            const expected = action.positionMs + elapsed;
            const position = playback.progress_ms;
            return position != null && Math.abs(position - expected) < 1800;
        }
        default:
            return false;
    }
}
