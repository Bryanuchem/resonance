import type { PlaybackDevice } from "./listeningRoom";

const base = "/api/listening-room";
export type MusicSource = "search" | "playlists" | "liked" | "recent";
export type SearchKind = "track" | "album" | "artist";

export interface MusicItem {
    title: string;
    kind: SearchKind | "playlist" | "episode";
    uri: string | null;
    subtitle: string;
    url: string | null;
    artwork_url?: string | null;
    playable: boolean;
    duration_ms?: number | null;
}

export interface MusicPage {
    items: MusicItem[];
    next_offset: number | null;
    next_cursor: string | null;
}

export async function musicRequest<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(base + path, { ...init, cache: "no-store" });
    if (!response.ok) {
        const data = await response.json().catch(() => null);
        const delay = response.headers.get("Retry-After");
        throw new Error(delay
            ? `Spotify is limiting requests. Try again in ${delay} seconds.`
            : data?.detail ?? "Spotify is temporarily unavailable.");
    }

    return response.status === 204 ? undefined as T : response.json();
}

export function fetchMusic(
    source: MusicSource,
    kind: SearchKind,
    query: string,
    offset: number,
    cursor: string | null,
    signal: AbortSignal,
) {
    const params = new URLSearchParams({ source, kind, q: query, offset: String(offset) });
    if (cursor) {
        params.set("cursor", cursor);
    }

    return musicRequest<MusicPage>(`/music?${params}`, { signal });
}

export function fetchDevices(signal: AbortSignal) {
    return musicRequest<PlaybackDevice[]>("/devices", { signal });
}

export function fetchQueue(signal: AbortSignal) {
    return musicRequest<MusicItem[]>("/queue", { signal });
}

export function setTrackSaved(uri: string, saved: boolean) {
    const params = new URLSearchParams({ uri, saved: String(saved) });
    return musicRequest<void>(`/music/saved?${params}`, { method: "POST" });
}

export function playSelection(uri: string) {
    return postMusic("/music/play", { uri });
}

export function playSequence(uris: string[]) {
    return postMusic("/music/play-sequence", { uris });
}

export function transferToDevice(deviceId: string) {
    return postMusic("/devices/transfer", { device_id: deviceId });
}

function postMusic(path: string, body: object) {
    return musicRequest<void>(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
}
