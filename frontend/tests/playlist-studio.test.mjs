import assert from "node:assert/strict";
import test from "node:test";

import {
    createDraft, createTrack, demoDraft, duplicateCount, edit, openDraft,
    reorder, transfer, travel,
} from "../src/utils/playlist.ts";
import { importDraft, readDrafts, writeDrafts } from "../src/utils/playlistStorage.ts";

test("reordering and holding tracks retain the original version and support undo / redo", () => {
    const draft = demoDraft();
    const original = draft.current;
    const opener = original.tracks[0];
    const moved = edit(openDraft(draft), reorder(original, 0, 2));
    assert.equal(moved.draft.current.tracks[2], opener);
    assert.equal(original.tracks[0], opener);
    assert.equal(reorder(original, -1, 2), original);

    const held = edit(moved, transfer(moved.draft.current, opener, "candidates"));
    assert.equal(held.draft.current.candidates.at(-1), opener);
    assert.equal(held.draft.current.tracks.includes(opener), false);
    const back = travel(held, "past");
    assert.deepEqual(back.draft.current, moved.draft.current);
    assert.deepEqual(travel(back, "future").draft.current, held.draft.current);

    const restored = edit(back, original);
    assert.equal(restored.future.length, 0);
    assert.deepEqual(travel(restored, "past").draft.current, moved.draft.current);
});

test("detects repeats by recording URI or local title and artist", () => {
    const track = createTrack("Half Light", "June Static");
    const other = createTrack("Half light ", "june static");
    assert.equal(duplicateCount([track, other]), 1);
    assert.equal(duplicateCount([track, { ...other, artist: "Else" }]), 0);
    assert.equal(duplicateCount([{ ...track, uri: "a" }, { ...other, uri: "b" }]), 0);
    assert.equal(duplicateCount([{ ...track, uri: "a" }, { ...other, uri: "a" }]), 1);
});

test("round trip import is independent and rejects unsupported or malformed drafts", () => {
    const draft = demoDraft();
    draft.versions.push(draft.current);
    const copy = importDraft(JSON.stringify(draft));
    assert.notEqual(copy.id, draft.id);
    assert.deepEqual(copy.current, draft.current);
    assert.deepEqual(copy.versions, draft.versions);
    assert.throws(() => importDraft(JSON.stringify(createDraft("Stream", "spotify"))));
    assert.throws(() => importDraft(JSON.stringify({ ...draft, versions: [{}] })));
    draft.current.candidates.push(draft.current.tracks[0]);
    assert.throws(() => importDraft(JSON.stringify(draft)));
});

test("only local drafts persist and stale tabs cannot overwrite changes", (context) => {
    const store = new Map();
    Object.defineProperty(globalThis, "localStorage", {
        configurable: true,
        value: {
            getItem: (key) => store.get(key) ?? null,
            setItem: (key, value) => store.set(key, value),
        },
    });
    context.after(() => delete globalThis.localStorage);
    const local = demoDraft();
    const raw = writeDrafts([local, createDraft("Live", "spotify")], null);
    assert.deepEqual(readDrafts().drafts, [local]);
    assert.throws(() => writeDrafts([], null), /another tab/);
    writeDrafts([], raw);
    assert.deepEqual(readDrafts().drafts, []);
});

test("timing is honest for missing durations and section runs remain contiguous", async () => {
    const { timingLabel, sectionRuns, timing } = await import("../src/utils/playlist.ts");
    const draft = demoDraft();
    assert.equal(timingLabel(draft.current.tracks), "18:42");
    const missing = createTrack("Unknown", "Somebody");
    assert.equal(timingLabel([...draft.current.tracks, missing]), "18:42 + unknown");
    assert.equal(timing([missing]).unknown, 1);
    assert.equal(timingLabel([missing]), "—");
    assert.deepEqual(sectionRuns(draft.current.tracks).map((run) => run.name), ["Opening", "Midnight", "Last light"]);
});

test("insert exact positions, move selections in order and move into sections atomically", async () => {
    const { insertTrack, moveSelection, moveSelectionBy, moveToSection } = await import("../src/utils/playlist.ts");
    const original = demoDraft().current;
    const candidate = original.candidates[0];
    const inserted = insertTrack(original, candidate, 1);
    assert.equal(inserted.tracks[1].id, candidate.id);
    assert.equal(inserted.tracks[1].section, "Opening");
    assert.equal(inserted.candidates.length, 2);
    const ids = [inserted.tracks[1].id, inserted.tracks[2].id];
    const moved = moveSelectionBy(inserted, ids, 1);
    assert.deepEqual(moved.tracks.slice(2, 4).map((track) => track.id), ids);
    assert.deepEqual(moveSelectionBy(moved, ids, -1).tracks.map((track) => track.id), inserted.tracks.map((track) => track.id));
    const placed = moveSelection(moved, ids, 0, "Opening");
    assert.deepEqual(placed.tracks.slice(0, 2).map((track) => track.id), ids);
    const sectioned = moveToSection(inserted, ids, "Last light");
    assert.deepEqual(sectioned.tracks.slice(-2).map((track) => track.id), ids);
    assert(sectioned.tracks.slice(-2).every((track) => track.section === "Last light"));
    assert.equal(original.tracks.length, 5);
});

test("comparison detects occurrence identity, named snapshots and independent copies", async () => {
    const { compareSequences, saveNamedVersion, versionDetail, duplicateDraft } = await import("../src/utils/playlist.ts");
    const draft = demoDraft();
    draft.versions.push(draft.current);
    const newer = saveNamedVersion(draft, "Original", "2026-12-28T12:00:00.000Z");
    assert.equal(versionDetail(newer, 0).label, "Version 1");
    assert.equal(versionDetail(newer, 1).label, "Original");
    const copy = duplicateDraft(newer);
    assert.notEqual(copy.id, draft.id);
    assert(copy.current.name.endsWith("(copy)"));
    copy.current.tracks[0].note = "changed";
    assert.notEqual(copy.current.tracks[0].note, newer.current.tracks[0].note);
    const added = { ...draft.current.tracks[0], id: crypto.randomUUID() };
    const changed = { ...draft.current, tracks: [draft.current.tracks[1], added, ...draft.current.tracks.slice(2)] };
    const rows = compareSequences(changed, draft.current);
    assert.equal(rows.filter((row) => row.status === "Added").length, 1);
    assert.equal(rows.filter((row) => row.status === "Removed").length, 1);
    assert.equal(rows.filter((row) => row.status === "Moved").length, 1);
    assert.equal(compareSequences(changed, draft.current, false).filter((row) => row.status === "Added").length, 0);
    const live = duplicateDraft(createDraft("Spotify", "spotify", [{ ...added, uri: "spotify:track:abc" }]));
    assert.equal(live.source, "spotify");
    assert.throws(() => importDraft(JSON.stringify(live)));
});

test("local draft import strips unknown provider metadata while preserving known local timing and names", async () => {
    const { saveNamedVersion } = await import("../src/utils/playlist.ts");
    const draft = saveNamedVersion(demoDraft(), "Original");
    const payload = structuredClone(draft);
    payload.current.tracks[0].providerPrivate = { token: "must-not-copy" };
    payload.providerData = { token: "must-not-copy" };
    const imported = importDraft(JSON.stringify(payload));
    assert.equal(imported.current.tracks[0].durationMs, draft.current.tracks[0].durationMs);
    assert.equal(imported.versionDetails[0].label, "Original");
    assert(!JSON.stringify(imported).includes("must-not-copy"));
    payload.current.tracks[0].uri = "spotify:track:abc";
    assert.throws(() => importDraft(JSON.stringify(payload)));
});
