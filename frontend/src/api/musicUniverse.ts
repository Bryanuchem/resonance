export type Artist = {
    id: string;
    name: string;
    description: string;
};

export type ReleaseGroup = {
    id: string;
    title: string;
    date: string;
    kind: string;
    artists: Artist[];
};

export type Discography = {
    artist: Artist;
    groups: ReleaseGroup[];
    relationships: { artist: Artist; label: string }[];
    total: number;
};

export type Editions = {
    total: number;
    releases: {
        id: string;
        title: string;
        date: string;
        country: string;
        labels: string[];
        recordings: { id: string; title: string; artists: Artist[] }[];
    }[];
};

export type CreditSource = {
    id: string;
    title: string;
    credits: { artist: Artist; label: string }[];
};

export type RecordingCredits = {
    recording: CreditSource;
    works: CreditSource[];
};

async function read<T>(path: string): Promise<T> {
    const response = await fetch(`/api/music-universe/${path}`);
    const data = await response.json();
    if (!response.ok) {
        throw new Error(typeof data.detail === "string" ? data.detail : "MusicBrainz is unavailable.");
    }
    return data;
}

export function searchArtists(name: string) {
    return read<Artist[]>(`artists?q=${encodeURIComponent(name)}`);
}

export function getDiscography(id: string, offset = 0) {
    return read<Discography>(`artists/${id}?offset=${offset}`);
}

export function getEditions(id: string, offset = 0) {
    return read<Editions>(`release-groups/${id}?offset=${offset}`);
}

export function getRecordingCredits(id: string) {
    return read<RecordingCredits>(`recordings/${id}/credits`);
}
