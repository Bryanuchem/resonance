export type ListeningMode = "demo" | "spotify";
export type PlaybackAction =
    | { type: "play" | "pause" | "next" | "previous" }
    | { type: "seek"; positionMs: number }
    | { type: "shuffle"; state: boolean }
    | { type: "repeat"; state: RepeatMode }
    | { type: "queue"; uri: string }
    | { type: "volume"; percent: number };

export async function sendPlaybackCommand(action: PlaybackAction): Promise<void> {
    const params = new URLSearchParams();
    if (action.type === "seek") {
        params.set("position_ms", String(action.positionMs));
    } else if (action.type === "volume") {
        params.set("volume_percent", String(action.percent));
    } else if (action.type === "shuffle" || action.type === "repeat") {
        params.set("state", String(action.state));
    } else if (action.type === "queue") {
        params.set("uri", action.uri);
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
    uri?: string | null;
    album_url?: string | null;
    artist_url?: string | null;
}

export type RepeatMode = "off" | "context" | "track";

export interface PlaybackDevice {
    id: string | null;
    name: string;
    is_active: boolean;
    is_restricted: boolean;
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
    device?: PlaybackDevice | null;
    shuffle?: boolean | null;
    repeat?: RepeatMode | null;
    disallowed?: string[];
    dj?: boolean;
}

export async function fetchNowPlaying(
    mode: ListeningMode,
    signal: AbortSignal,
    reconcileResume = false,
): Promise<NowPlaying> {
    const params = new URLSearchParams({ mode });
    if (reconcileResume) {
        params.set("reconcile_resume", "true");
    }

    const response = await fetch(
        `/api/listening-room/now-playing?${params}`,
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
