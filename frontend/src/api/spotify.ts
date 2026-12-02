export const spotifyLoginUrl = "/api/auth/spotify/login";

export interface SpotifyConnection {
    configured: boolean;
    connected: boolean;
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
