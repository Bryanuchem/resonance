import type { PlaylistDraft, PlaylistTrack, Sequence } from "./playlist";

const storageKey = "resonance.studio.v1";

function isText(value: unknown): value is string {
    return typeof value === "string" && Boolean(value.trim());
}

function isTrack(track: PlaylistTrack) {
    return track && isText(track.id) && isText(track.title) && isText(track.artist)
        && typeof track.note === "string" && !("uri" in track || "artwork" in track)
        && (track.section === undefined || typeof track.section === "string" && track.section.length <= 80)
        && (track.durationMs === undefined || Number.isSafeInteger(track.durationMs) && track.durationMs > 0);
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
        && draft.versions.every(isSequence)
        && (draft.versionDetails === undefined || Array.isArray(draft.versionDetails)
            && draft.versionDetails.length === draft.versions.length
            && draft.versionDetails.every((detail) => detail && isText(detail.label) && detail.label.length <= 100
                && (detail.savedAt === null || typeof detail.savedAt === "string" && Number.isFinite(Date.parse(detail.savedAt)))));
}

function cleanSequence(sequence: Sequence): Sequence {
    const cleanTrack = ({ id, title, artist, note, section, durationMs }: PlaylistTrack): PlaylistTrack =>
        ({ id, title, artist, note, ...(section !== undefined ? { section } : {}),
            ...(durationMs !== undefined ? { durationMs } : {}) });
    return { name: sequence.name, tracks: sequence.tracks.map(cleanTrack), candidates: sequence.candidates.map(cleanTrack) };
}

function cleanLocal(draft: PlaylistDraft): PlaylistDraft {
    return { id: draft.id, source: "local", ...(draft.demo === true ? { demo: true } : {}),
        current: cleanSequence(draft.current), versions: draft.versions.map(cleanSequence),
        ...(draft.versionDetails ? { versionDetails: draft.versionDetails.map(({ label, savedAt }) => ({ label, savedAt })) } : {}) };
}

export function importDraft(json: string): PlaylistDraft {
    const draft = JSON.parse(json);
    if (!isLocalDraft(draft)) throw new Error("Invalid draft.");
    return { ...cleanLocal(draft), id: crypto.randomUUID() };
}

export function downloadDraft(draft: PlaylistDraft) {
    if (!isLocalDraft(draft)) return;
    const link = document.createElement("a");
    const data = new Blob([JSON.stringify(cleanLocal(draft), null, 4)], { type: "application/json" });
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
    return { drafts: drafts.map(cleanLocal), raw };
}

export function writeDrafts(drafts: PlaylistDraft[], previous: string | null) {
    const locals = drafts.filter((draft) => draft.source === "local");
    if (!locals.every(isLocalDraft)) throw new Error("Local draft contains unsupported data. Export valid local edits before leaving.");
    const raw = JSON.stringify(locals.map(cleanLocal));
    if (raw === previous) return raw;
    if (localStorage.getItem(storageKey) !== previous) {
        throw new Error("Drafts changed in another tab. Export your edits before reloading.");
    }
    localStorage.setItem(storageKey, raw);
    return raw;
}
