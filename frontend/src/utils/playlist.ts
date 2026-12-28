export interface PlaylistTrack {
    id: string;
    title: string;
    artist: string;
    note: string;
    uri?: string;
    artwork?: string | null;
    durationMs?: number;
    section?: string;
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
    versionDetails?: { label: string; savedAt: string | null }[];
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
        { ...createTrack("Night Ferry", "Morrowfield"), note: "Start softly", section: "Opening", durationMs: 216000 },
        { ...createTrack("Open Window", "June Static"), section: "Opening", durationMs: 192000 },
        { ...createTrack("After the Rain", "The Lantern Hours"), section: "Midnight", durationMs: 247000 },
        { ...createTrack("Salt Lines", "Hollow Coast"), section: "Midnight", durationMs: 202000 },
        { ...createTrack("Half Light", "June Static"), note: "Let the last note ring", section: "Last light", durationMs: 265000 },
    ]);
    draft.current.candidates = [
        { ...createTrack("Tidal Maps", "Morrowfield"), durationMs: 211000 },
        { ...createTrack("Blue Windows", "The Lantern Hours"), durationMs: 223000 },
        { ...createTrack("Red Horizon", "Hollow Coast"), durationMs: 238000 },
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

export function durationLabel(ms: number) {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const remainder = String(seconds % 60).padStart(2, "0");
    if (minutes < 60) return minutes + ":" + remainder;
    return Math.floor(minutes / 60) + ":" + String(minutes % 60).padStart(2, "0") + ":" + remainder;
}

export function timing(tracks: PlaylistTrack[]) {
    let known = 0;
    let total = 0;
    for (const track of tracks) {
        if (typeof track.durationMs === "number" && Number.isFinite(track.durationMs) && track.durationMs > 0) {
            known++;
            total += track.durationMs;
        }
    }
    return { total, known, unknown: tracks.length - known };
}

export function timingLabel(tracks: PlaylistTrack[]) {
    const { total, known, unknown } = timing(tracks);
    return known ? durationLabel(total) + (unknown ? " + unknown" : "") : "—";
}

export function sectionOf(track?: PlaylistTrack) {
    return track?.section?.trim() || "";
}

export function sectionRuns(tracks: PlaylistTrack[]) {
    const runs: { name: string; start: number; tracks: PlaylistTrack[] }[] = [];
    tracks.forEach((track, index) => {
        const name = sectionOf(track);
        const last = runs.at(-1);
        if (last?.name === name) last.tracks.push(track);
        else runs.push({ name, start: index, tracks: [track] });
    });
    return runs;
}

export function moveSelection(sequence: Sequence, ids: string[], beforeIndex: number, section?: string) {
    const selected = new Set(ids);
    const moving = sequence.tracks.filter((track) => selected.has(track.id));
    if (!moving.length) return sequence;
    const clamped = Math.max(0, Math.min(sequence.tracks.length, beforeIndex));
    const remaining = sequence.tracks.filter((track) => !selected.has(track.id));
    const index = sequence.tracks.slice(0, clamped).filter((track) => !selected.has(track.id)).length;
    const updated = moving.map((track) => section === undefined ? track : { ...track, section: section.trim() });
    const tracks = [...remaining.slice(0, index), ...updated, ...remaining.slice(index)];
    return tracks.every((track, i) => track.id === sequence.tracks[i].id && sectionOf(track) === sectionOf(sequence.tracks[i]))
        ? sequence : { ...sequence, tracks };
}

export function moveSelectionBy(sequence: Sequence, ids: string[], direction: -1 | 1) {
    const selected = new Set(ids);
    const tracks = [...sequence.tracks];
    const start = direction === -1 ? 1 : tracks.length - 2;
    const end = direction === -1 ? tracks.length : -1;
    for (let i = start; i !== end && i >= 0 && i < tracks.length; i -= direction) {
        if (selected.has(tracks[i].id) && !selected.has(tracks[i + direction].id)) {
            const moved = tracks[i];
            const neighbor = tracks[i + direction];
            tracks[i] = neighbor;
            tracks[i + direction] = sectionOf(moved) === sectionOf(neighbor) ? moved
                : { ...moved, section: sectionOf(neighbor) };
        }
    }
    return tracks.every((track, index) => track === sequence.tracks[index]) ? sequence : { ...sequence, tracks };
}

export function moveToSection(sequence: Sequence, ids: string[], name: string) {
    const section = name.trim();
    const selected = new Set(ids);
    let matching = -1;
    sequence.tracks.forEach((track, index) => { if (!selected.has(track.id) && sectionOf(track) === section) matching = index; });
    return moveSelection(sequence, ids, matching < 0 ? sequence.tracks.length : matching + 1, section);
}

export function insertTrack(sequence: Sequence, track: PlaylistTrack, beforeIndex: number) {
    const index = Math.max(0, Math.min(sequence.tracks.length, beforeIndex));
    const section = sectionOf(sequence.tracks[index] ?? sequence.tracks.at(-1));
    const item = section ? { ...track, section } : { ...track, section: "" };
    return {
        ...sequence,
        candidates: sequence.candidates.filter((candidate) => candidate.id !== track.id),
        tracks: [...sequence.tracks.slice(0, index), item, ...sequence.tracks.slice(index)],
    };
}

export function duplicateDraft(draft: PlaylistDraft): PlaylistDraft {
    const copy = structuredClone(draft);
    return { ...copy, id: crypto.randomUUID(), current: { ...copy.current, name: copy.current.name.slice(0, 93) + " (copy)" } };
}

export function versionDetail(draft: PlaylistDraft, index: number) {
    return draft.versionDetails?.[index] ?? { label: "Version " + (index + 1), savedAt: null };
}

export function saveNamedVersion(draft: PlaylistDraft, label: string, savedAt = new Date().toISOString()) {
    const versionDetails = [...draft.versions.map((_, index) => versionDetail(draft, index)),
        { label: label.trim().slice(0, 100) || "Version " + (draft.versions.length + 1), savedAt }];
    return { ...draft, versions: [...draft.versions, draft.current], versionDetails };
}

export interface ComparisonRow {
    track: PlaylistTrack;
    before?: number;
    after?: number;
    status: "Added" | "Removed" | "Moved" | "Same";
    edited: boolean;
}

export function compareSequences(current: Sequence, reference: Sequence, sameDraft = true) {
    const before = reference.tracks;
    const after = current.tracks;
    const remaining = new Set(after.map((_, i) => i));
    const matches = new Map<number, number>();
    // Track identity wins within versions of one draft, including intentional repeats.
    before.forEach((track, i) => {
        const match = after.findIndex((candidate, j) => remaining.has(j) && candidate.id === track.id && trackKey(candidate) === trackKey(track));
        if (match >= 0) { matches.set(i, match); remaining.delete(match); }
    });
    // Separate drafts may assign fresh identities; match repeated recordings by occurrence.
    if (!sameDraft) before.forEach((track, i) => {
        if (matches.has(i)) return;
        const match = [...remaining].find((j) => trackKey(after[j]) === trackKey(track));
        if (match !== undefined) { matches.set(i, match); remaining.delete(match); }
    });
    const rows: ComparisonRow[] = before.map((track, i) => {
        const j = matches.get(i);
        if (j === undefined) return { track, before: i + 1, status: "Removed", edited: false };
        const next = after[j];
        return { track: next, before: i + 1, after: j + 1, status: i === j ? "Same" : "Moved",
            edited: track.note !== next.note || sectionOf(track) !== sectionOf(next) || track.durationMs !== next.durationMs };
    });
    remaining.forEach((j) => rows.push({ track: after[j], after: j + 1, status: "Added", edited: false }));
    return rows;
}
