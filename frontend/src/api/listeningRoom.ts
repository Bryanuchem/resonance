export type ListeningMode = "demo" | "spotify";
export type PlaybackAction =
    | { type: "play" | "pause" | "next" | "previous" }
    | { type: "seek"; positionMs: number }
    | { type: "volume"; percent: number };

export async function sendPlaybackCommand(action: PlaybackAction): Promise<void> {
    const params = new URLSearchParams();
    if (action.type === "seek") {
        params.set("position_ms", String(action.positionMs));
    } else if (action.type === "volume") {
        params.set("volume_percent", String(action.percent));
    }

    const query = params.size ? `?${params}` : "";
    const response = await fetch(`/api/listening-room/playback/${action.type}${query}`, {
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
    | "interlude"
    | "disconnected"
    | "unavailable";

export interface Track {
    title: string;
    artist: string;
    artists?: string[];
    album: string;
    artwork_url: string | null;
    spotify_url: string | null;
}

export interface NowPlaying {
    mode: ListeningMode;
    status: PlaybackStatus;
    track: Track | null;
    message: string | null;
    progress_ms?: number | null;
    duration_ms?: number | null;
    volume_percent?: number | null;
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

export async function fetchUpcomingTrack(signal: AbortSignal): Promise<Track | null> {
    const response = await fetch("/api/listening-room/up-next", { signal, cache: "no-store" });
    return response.ok ? response.json() : null;
}
