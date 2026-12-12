import assert from "node:assert/strict";
import { test } from "node:test";

import { clipOffset, ClipPlayer } from "../src/arcade/audio.ts";
import { rankedSnapshot } from "../src/arcade/charts.ts";
import { buildDeck } from "../src/arcade/deck.ts";
import { demoRecordings, eligibleRecordings, localRecordings } from "../src/arcade/library.ts";
import { applyNotes } from "../src/arcade/metadata.ts";
import { games } from "../src/arcade/types.ts";

const settings = { seed: 1024, rounds: 5, recordings: demoRecordings };

test("all decks are deterministic with unique rounds and unambiguous credited answers", () => {
    for (const game of games) {
        const deck = buildDeck({ ...settings, game });
        assert.deepEqual(deck, buildDeck({ ...settings, game }));
        assert.equal(new Set(deck.map((card) => card.id)).size, deck.length);
        for (const question of deck) {
            assert.ok(question.choices.includes(question.answer));
            assert.equal(new Set(question.choices).size, question.choices.length);
            assert.ok(question.choices.length >= 2);
            assert.ok(question.source);
            assert.ok(question.explanation);
        }
        if (game === "Party Mix") {
            assert.equal(new Set(deck.slice(0, 3).map((card) => card.game)).size, 3);
        }
    }
});

test("a limited library never falls back to unfamiliar material", () => {
    const files = ["Echo - Blue.mp3", "Echo - blue.ogg", "Echo - Red.wav", "text.txt"]
        .map((name) => new File(["audio"], name));
    const recordings = localRecordings(files);
    assert.equal(recordings.length, 2);
    assert.throws(() => buildDeck({ ...settings, game: "Name That Tune", recordings }), /2 eligible/);
    assert.throws(() => buildDeck({ ...settings, game: "Who Sang It", recordings }), /artists/);
    const tracks = eligibleRecordings(demoRecordings, {
        genre: "Soul", discoveredFrom: "2020-01-01", lastPlayedTo: "2020-12-31",
    });
    assert.deepEqual(tracks.map((item) => item.title), ["Amber Skies"]);
});

test("optional independent notes only match selected files and valid history", () => {
    const file = "Artist - Song.mp3";
    const recordings = localRecordings([new File(["audio"], file)]);
    const row = { file, year: 2020, genre: "Afrobeats", favourite: true, plays: 24 };
    const annotated = applyNotes(recordings, JSON.stringify([row]));
    const filters = { genre: "Afrobeats", fromYear: 2020, toYear: 2020, familiarity: "Frequent" };
    assert.equal(eligibleRecordings(annotated, filters).length, 1);
    assert.equal(eligibleRecordings(recordings, filters).length, 0);
    assert.throws(() => applyNotes(recordings, JSON.stringify([{ file: "other.wav" }])), /match/);
    assert.throws(() => applyNotes(recordings, JSON.stringify([row, row])), /one entry/);
    const draft = { ...row, discovered: "2024-02-30" };
    assert.throws(() => applyNotes(recordings, JSON.stringify([draft])), /valid date/);
});

test("chart snapshots reject stale rows, duplicates and unknown counts", () => {
    const week = "2026-12-06";
    const valid = { title: "Night", previous: 123, current: 234, week };
    const input = [
        valid, valid,
        { ...valid, title: "Late", week: "2025-12-06" },
        { ...valid, title: "Day", current: null },
        { ...valid, title: "Dawn", previous: -1 },
    ];
    assert.deepEqual(rankedSnapshot(input, week), [valid]);
});

test("clips fit their source, avoid silent intros and replay from a seeded offset", () => {
    const signal = new Float32Array(8000);
    assert.throws(() => clipOffset(signal, 1000, 1, 0), /audible/);
    signal.fill(0.12, 2500);
    for (const length of [0.5, 1, 3, 5]) {
        const start = clipOffset(signal, 1000, length, 42);
        assert.equal(start, clipOffset(signal, 1000, length, 42));
        assert.ok(start >= 2 && start + length <= 8);
    }
    assert.throws(() => clipOffset(signal, 1000, 9, 42), /short/);
});

test("buzz during decode cancels delayed playback", async (t) => {
    let complete;
    let started = 0;
    class Context {
        async resume() {}
        async decodeAudioData() {
            return new Promise((resolve) => { complete = resolve; });
        }
        createBufferSource() { started++; }
        close() {}
    }
    t.after(() => { delete globalThis.AudioContext; });
    globalThis.AudioContext = Context;
    const player = new ClipPlayer();
    const pending = player.play({ file: new File(["audio"], "song.ogg") }, 1, 1);
    await new Promise((resolve) => setImmediate(resolve));
    player.stop();
    complete({});
    await pending;
    assert.equal(started, 0);
    player.dispose();
});
