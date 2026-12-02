export interface ObservatoryArtist {
    id: string;
    name: string;
}

export interface RankedListen {
    id: string;
    title: string;
    listens: number;
}

export interface ArtistPerformance {
    artist: ObservatoryArtist;
    listens: number;
    trend: { month: string; listens: number }[];
    songs: RankedListen[];
    albums: RankedListen[];
}

export interface ObservatoryComparison {
    artists: ArtistPerformance[];
    coverage_start: string | null;
    coverage_end: string | null;
}

export interface ObservatoryFilters {
    start: string;
    end: string;
    releaseYear: string;
}

async function getObservatory<T>(path: string, params: URLSearchParams, signal: AbortSignal) {
    const response = await fetch(`/api/observatory/${path}?${params}`, { signal, cache: "no-store" });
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
    const params = new URLSearchParams();
    artists.forEach((artist) => params.append("artist", artist.id));
    if (filters.start) params.set("start", filters.start);
    if (filters.end) params.set("end", filters.end);
    if (filters.releaseYear) params.set("release_year", filters.releaseYear);
    return getObservatory<ObservatoryComparison>("comparison", params, signal);
}
