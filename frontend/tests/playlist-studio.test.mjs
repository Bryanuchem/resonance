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
