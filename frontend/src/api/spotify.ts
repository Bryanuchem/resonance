export const spotifyLoginUrl = "/api/auth/spotify/login?controls=true&library=true";

export interface SpotifyConnection {
    configured: boolean;
    connected: boolean;
    can_control: boolean;
    can_read_playback: boolean;
    can_use_library: boolean;
    can_publish: boolean;
}

export async function fetchSpotifyConnection(
    signal: AbortSignal,
): Promise<SpotifyConnection> {
    const response = await fetch("/api/auth/spotify/status", {
        signal,
        cache: "no-store",
    });

    if (!response.ok) {
        throw new Error("Could not check the Spotify connection.");
    }

    return response.json();
}

export async function disconnectSpotify(): Promise<void> {
    const response = await fetch("/api/auth/spotify/logout", {
        method: "POST",
    });

    if (!response.ok) {
        throw new Error("Could not disconnect Spotify.");
    }
}
