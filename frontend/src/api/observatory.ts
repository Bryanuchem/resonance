export interface ObservatoryArtist {
    id: string;
    name: string;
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
    feature_streams?: number | null;
    years?: { year: number; streams: number; songs: RankedStream[] }[];
}

export type ObservatoryFilters =
    | { view: "snapshot"; releaseYear: string }
    | { view: "chart"; start: string; end: string; market: string; frequency: string }
    | { view: "history"; start: string; end: string; releaseYear: string };

async function getObservatory<T>(path: string, params: URLSearchParams, signal: AbortSignal) {
    const response = await fetch(`/api/observatory/kworb/${path}?${params}`, { signal, cache: "no-store" });
    if (!response.ok) {
        const error = await response.json().catch(() => null);
        const detail = typeof error?.detail === "string" ? error.detail : "Observatory data is unavailable.";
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

export function loadComparison(
    artists: ObservatoryArtist[],
    filters: ObservatoryFilters,
    signal: AbortSignal,
) {
    const params = new URLSearchParams({ view: filters.view });
    artists.forEach((artist) => params.append("artist", artist.id));
    if (filters.view === "snapshot") {
        if (filters.releaseYear) params.set("release_year", filters.releaseYear);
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
    return getObservatory<{
        artists: ArtistPerformance[];
        indexing?: boolean;
        source?: "fictional" | "kworb" | "local";
    }>("comparison", params, signal);
}
