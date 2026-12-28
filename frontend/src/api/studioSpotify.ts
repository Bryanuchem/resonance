import { musicRequest, type MusicItem, type MusicPage } from "./music";
import { createTrack, type PlaylistTrack } from "../utils/playlist";

export function isSpotifyTrack(item: MusicItem): item is MusicItem & { uri: string } {
    return item.kind === "track" && item.playable
        && /^spotify:track:[a-zA-Z0-9]{22}$/.test(item.uri ?? "");
}

export function spotifyTrack(item: MusicItem) {
    if (!isSpotifyTrack(item)) return null;
    return {
        ...createTrack(item.title, item.subtitle),
        uri: item.uri,
        artwork: item.artwork_url,
        ...(typeof item.duration_ms === "number" && Number.isSafeInteger(item.duration_ms) && item.duration_ms > 0
            ? { durationMs: item.duration_ms } : {}),
    };
}

export async function importPlaylist(
    uri: string,
    signal: AbortSignal,
    progress: (count: number) => void,
) {
    let offset = 0;
    let skipped = 0;
    const tracks: PlaylistTrack[] = [];

    while (true) {
        const query = new URLSearchParams({ uri, offset: String(offset) });
        const page = await musicRequest<MusicPage & { skipped: number }>(
            `/music/playlist?${query}`, { signal },
        );
        skipped += page.skipped ?? 0;
        for (const item of page.items) {
            const track = spotifyTrack(item);
            if (track) tracks.push(track);
            else skipped += 1;
        }
        progress(tracks.length);
        if (page.next_offset === null) break;
        if (!Number.isInteger(page.next_offset) || page.next_offset <= offset) {
            throw new Error("Playlist order could not be verified. Please try importing again.");
        }
        offset = page.next_offset;
    }
    return { tracks, skipped };
}
