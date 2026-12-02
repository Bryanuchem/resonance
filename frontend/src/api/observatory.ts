export interface ObservatoryArtist {
    id: string;
    name: string;
}

export interface RankedStream {
    id: string;
    title: string;
    streams: number;
    daily: number | null;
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
    chart_sample: string[];
}

export type ObservatoryFilters =
    | { view: "snapshot"; releaseYear: string }
    | { view: "chart"; start: string; end: string; market: string; frequency: string };

async function getObservatory<T>(path: string, params: URLSearchParams, signal: AbortSignal) {
    const response = await fetch(`/api/observatory/kworb/${path}?${params}`, { signal, cache: "no-store" });
    if (!response.ok) {
        const error = await response.json().catch(() => null);
        const detail = typeof error?.detail === "string" ? error.detail : "Observatory data is unavailable.";
        throw new Error(detail);
    }
    return response.json() as Promise<T>;
}

export function findArtists(term: string, signal: AbortSignal) {
    return getObservatory<ObservatoryArtist[]>("artists", new URLSearchParams({ q: term }), signal);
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
        params.set("market", filters.market);
        params.set("frequency", filters.frequency);
    }
    return getObservatory<{ artists: ArtistPerformance[] }>("comparison", params, signal);
}
