export interface PlaylistTrack {
    id: string;
    title: string;
    artist: string;
    note: string;
    uri?: string;
    artwork?: string | null;
}

export interface Sequence {
    name: string;
    tracks: PlaylistTrack[];
    candidates: PlaylistTrack[];
}

export interface PlaylistDraft {
    id: string;
    source: "local" | "spotify";
    demo?: boolean;
    current: Sequence;
    versions: Sequence[];
}

export interface Session {
    draft: PlaylistDraft;
    past: Sequence[];
    future: Sequence[];
}

export function createTrack(title: string, artist: string): PlaylistTrack {
    return { id: crypto.randomUUID(), title, artist, note: "" };
}

export function createDraft(
    name: string,
    source: PlaylistDraft["source"] = "local",
    tracks: PlaylistTrack[] = [],
): PlaylistDraft {
    return {
        id: crypto.randomUUID(),
        source,
        current: { name, tracks, candidates: [] },
        versions: [],
    };
}

export function demoDraft() {
    const draft = createDraft("After hours", "local", [
        { ...createTrack("Night Ferry", "Morrowfield"), note: "Opener · Start softly" },
        createTrack("Open Window", "June Static"),
        createTrack("After the Rain", "The Lantern Hours"),
        createTrack("Salt Lines", "Hollow Coast"),
        { ...createTrack("Half Light", "June Static"), note: "Closer · Let the last note ring" },
    ]);
    draft.current.candidates = [
        createTrack("Tidal Maps", "Morrowfield"),
        createTrack("Blue Windows", "The Lantern Hours"),
        createTrack("Red Horizon", "Hollow Coast"),
    ];
    return { ...draft, demo: true };
}

export function trackKey({ uri, title, artist }: PlaylistTrack) {
    return uri ?? JSON.stringify([title.trim().toLowerCase(), artist.trim().toLowerCase()]);
}

export function duplicateCount(tracks: PlaylistTrack[]) {
    return tracks.length - new Set(tracks.map(trackKey)).size;
}

export function reorder(sequence: Sequence, from: number, to: number) {
    const tracks = sequence.tracks.slice();
    if (!tracks[from] || !tracks[to] || from === to) return sequence;

    const [track] = tracks.splice(from, 1);
    tracks.splice(to, 0, track);
    return { ...sequence, tracks };
}

export function transfer(sequence: Sequence, track: PlaylistTrack, to: "tracks" | "candidates") {
    const from = to === "tracks" ? "candidates" : "tracks";
    return {
        ...sequence,
        [from]: sequence[from].filter((row) => row.id !== track.id),
        [to]: [...sequence[to], track],
    };
}

export function openDraft(draft: PlaylistDraft): Session {
    return { draft, past: [], future: [] };
}

export function edit(session: Session, next: Sequence): Session {
    const { draft, past } = session;
    if (draft.current === next) return session;
    return {
        draft: { ...draft, current: next },
        past: [...past.slice(-49), draft.current],
        future: [],
    };
}

export function travel(session: Session, direction: "past" | "future"): Session {
    const next = session[direction].at(-1);
    if (!next) return session;
    const other = direction === "past" ? "future" : "past";
    return {
        ...session,
        draft: { ...session.draft, current: next },
        [direction]: session[direction].slice(0, -1),
        [other]: [...session[other], session.draft.current],
    };
}
