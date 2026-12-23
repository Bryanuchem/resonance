export interface ObservatoryArtist {
    id: string;
    name: string;
}

interface ObservatorySources {
    snapshot: "kworb" | "fictional";
    history: "local" | "fictional";
    examples: ObservatoryArtist[];
}

export function loadSources(signal: AbortSignal) {
    return getObservatory<ObservatorySources>("sources", new URLSearchParams(), signal);
}

export interface RankedStream {
    id: string;
    title: string;
    streams: number;
    daily: number | null;
    credit?: "lead" | "feature" | null;
    release_date?: string | null;
}

export interface ArtistPerformance {
    artist: ObservatoryArtist;
    streams: number | null;
    daily: number | null;
    songs_as_of: string | null;
    albums_as_of: string | null;
    trend: { month: string; streams: number }[];
    songs: RankedStream[];
    albums: RankedStream[];
    chart_tracks?: number;
    chart_indexed?: number;
    chart_failed?: number;
    observed_tracks?: number | null;
    undated_tracks?: number | null;
    release_indexing?: boolean;
    release_tracks_total?: number | null;
    release_tracks_pending?: number | null;
    release_retry_at?: string | null;
    release_cross_editions?: boolean;
    release_reconnect?: boolean;
    observed_chart_dates?: number | null;
    lead_streams?: number | null;
    solo_streams?: number | null;
    feature_streams?: number | null;
    years?: { year: number; streams: number; songs: RankedStream[] }[];
}

export type ObservatoryFilters =
    | { view: "snapshot"; releaseYear: string; sortBy?: "cumulative" | "daily" }
    | { view: "chart"; start: string; end: string; market: string; frequency: string }
    | { view: "history"; start: string; end: string; releaseYear: string };

export const songLimits = ["5", "10", "15", "50", "100", "all"] as const;
export type SongLimit = typeof songLimits[number];

async function getObservatory<T>(path: string, params: URLSearchParams, signal: AbortSignal) {
    const query = params.toString();
    const url = `/api/observatory/kworb/${path}${query ? `?${query}` : ""}`;
    const response = await fetch(url, { signal, cache: "no-store" });
    if (!response.ok) {
        const error = await response.json().catch(() => null);
        const detail = typeof error?.detail === "string" ? error.detail : "Observatory data is unavailable.";
        const seconds = Number(response.headers.get("Retry-After"));
        if (response.status === 429 && Number.isFinite(seconds) && seconds > 0) {
            const resume = new Date(Date.now() + seconds * 1000);
            throw new Error(`${detail} Retry after ${resume.toLocaleString()}.`);
        }
        throw new Error(detail);
    }
    return response.json() as Promise<T>;
}

export function findArtists(term: string, signal: AbortSignal, history = false) {
    const params = new URLSearchParams({ q: term, view: history ? "history" : "snapshot" });
    return getObservatory<ObservatoryArtist[]>("artists", params, signal);
}

export function loadSongArtists(track: string, signal: AbortSignal) {
    return getObservatory<string[]>("song-artists", new URLSearchParams({ track }), signal);
}

export async function loadComparison(
    artists: ObservatoryArtist[],
    filters: ObservatoryFilters,
    signal: AbortSignal,
    songLimit: SongLimit = "10",
) {
    const params = new URLSearchParams({ view: filters.view });
    params.set("song_limit", songLimit);
    artists.forEach((artist) => params.append("artist", artist.id));
    if (filters.view === "snapshot") {
        if (filters.releaseYear) params.set("release_year", filters.releaseYear);
        if (filters.sortBy === "daily") params.set("sort_by", "daily");
    } else {
        params.set("start", filters.start);
        params.set("end", filters.end);
        if (filters.view === "chart") {
            params.set("market", filters.market);
            params.set("frequency", filters.frequency);
        } else if (filters.releaseYear) {
            params.set("release_year", filters.releaseYear);
        }
    }
    const comparison = await getObservatory<{
        artists: ArtistPerformance[];
        indexing?: boolean;
        source?: "fictional" | "kworb" | "local";
    }>("comparison", params, signal);

    if (filters.view !== "snapshot" || comparison.source === "fictional") return comparison;

    return {
        ...comparison,
        artists: comparison.artists.map((artist) => ({
            ...artist,
            albums: artist.albums.map((album) => ({
                ...album,
                title: album.title
                    .replace(/^\^\s+/, "")
                    .replace(/[[(]Remixes(\s+#\d+)?[\])]/gi, "[Remix$1]"),
            })),
        })),
    };
}
