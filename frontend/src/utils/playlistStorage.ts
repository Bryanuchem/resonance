import type { PlaylistDraft, PlaylistTrack, Sequence } from "./playlist";

const storageKey = "resonance.studio.v1";

function isText(value: unknown): value is string {
    return typeof value === "string" && Boolean(value.trim());
}

function isTrack(track: PlaylistTrack) {
    return track && isText(track.id) && isText(track.title) && isText(track.artist)
        && typeof track.note === "string" && !("uri" in track || "artwork" in track);
}

function isSequence(sequence: Sequence) {
    if (!sequence || !isText(sequence.name)
        || !Array.isArray(sequence.tracks) || !Array.isArray(sequence.candidates)) return false;

    const rows = [...sequence.tracks, ...sequence.candidates];
    return rows.every(isTrack) && rows.length === new Set(rows.map((row) => row.id)).size;
}

function isLocalDraft(draft: PlaylistDraft) {
    return draft && draft.source === "local" && isText(draft.id)
        && isSequence(draft.current) && Array.isArray(draft.versions)
        && draft.versions.every(isSequence);
}

export function importDraft(json: string): PlaylistDraft {
    const draft = JSON.parse(json);
    if (!isLocalDraft(draft)) throw new Error("Invalid draft.");
    return { ...draft, id: crypto.randomUUID() };
}

export function downloadDraft(draft: PlaylistDraft) {
    if (!isLocalDraft(draft)) return;
    const link = document.createElement("a");
    const data = new Blob([JSON.stringify(draft, null, 4)], { type: "application/json" });
    link.download = draft.current.name.replace(/[^a-zA-Z0-9 -]/g, "_") + ".json";
    link.href = URL.createObjectURL(data);
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function readDrafts(): { drafts: PlaylistDraft[]; raw: string | null } {
    const raw = localStorage.getItem(storageKey);
    if (raw === null) return { drafts: [], raw };

    const drafts = JSON.parse(raw);
    if (!Array.isArray(drafts) || !drafts.every(isLocalDraft)
        || new Set(drafts.map((draft) => draft.id)).size !== drafts.length) {
        throw new Error("Stored drafts could not be read.");
    }
    return { drafts, raw };
}

export function writeDrafts(drafts: PlaylistDraft[], previous: string | null) {
    const raw = JSON.stringify(drafts.filter((draft) => draft.source === "local"));
    if (raw === previous) return raw;
    if (localStorage.getItem(storageKey) !== previous) {
        throw new Error("Drafts changed in another tab. Export your edits before reloading.");
    }
    localStorage.setItem(storageKey, raw);
    return raw;
}
