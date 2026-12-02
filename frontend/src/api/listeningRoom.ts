export type ListeningMode = "demo" | "spotify";
export type PlaybackAction = "play" | "pause" | "next" | "previous";

export async function sendPlaybackCommand(action: PlaybackAction): Promise<void> {
    const response = await fetch(`/api/listening-room/playback/${action}`, {
        method: "POST",
    });

    if (response.ok) {
        return;
    }

    const body = await response.json().catch(() => null);
    const detail = typeof body?.detail === "string"
        ? body.detail
        : "Could not confirm the Spotify command.";

    throw new Error(detail);
}

export type PlaybackStatus =
    | "playing"
    | "paused"
    | "idle"
    | "disconnected"
    | "unavailable";

export interface Track {
    title: string;
    artist: string;
    album: string;
    artwork_url: string | null;
    spotify_url: string | null;
}

export interface NowPlaying {
    mode: ListeningMode;
    status: PlaybackStatus;
    track: Track | null;
    message: string | null;
    retry_after_seconds?: number | null;
}

export async function fetchNowPlaying(
    mode: ListeningMode,
    signal: AbortSignal,
): Promise<NowPlaying> {
    const response = await fetch(
        `/api/listening-room/now-playing?mode=${mode}`,
        { signal, cache: "no-store" },
    );

    if (!response.ok) {
        throw new Error("Could not load the Listening Room.");
    }

    return response.json();
}
