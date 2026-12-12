export interface Publication {
    url: string;
    confirmed_tracks: number;
    issue: string | null;
}

export async function createPrivatePlaylist(name: string, uris: string[]): Promise<Publication> {
    const response = await fetch("/api/playlist-studio/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, uris, confirmed: true }),
    });

    const result = await response.json().catch(() => null);
    if (response.status === 422) {
        throw new Error("Check the playlist name and track IDs. A draft can hold up to 10,000 tracks.");
    }
    if (!response.ok || !result) {
        throw new Error(result?.detail || "Spotify did not confirm creation.");
    }
    return result;
}
