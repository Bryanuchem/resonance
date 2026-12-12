import assert from "node:assert/strict";
import test from "node:test";

import { confirmsPlaybackChange } from "../src/utils/playbackConfirmation.ts";
import { formatTrackCredit } from "../src/utils/trackCredit.ts";
import { createDemo, updateDemo } from "../src/utils/demoPlayback.ts";

const playback = { mode: "spotify", status: "playing", track: null, message: null };

test("samples taken before the command cannot confirm it", () => {
    assert.equal(confirmsPlaybackChange({ type: "play" }, 300, playback, 299), false);
    assert.equal(confirmsPlaybackChange({ type: "play" }, 300, playback, 500), true);
});

test("stale pause and volume values do not confirm optimistic controls", () => {
    assert.equal(confirmsPlaybackChange({ type: "pause" }, 300, playback, 500), false);
    assert.equal(confirmsPlaybackChange(
        { type: "volume", percent: 30 }, 300, { ...playback, volume_percent: 60 }, 500,
    ), false);
});

test("shuffle and repeat keep their optimistic state until Spotify matches it", () => {
    const result = { ...playback, shuffle: true, repeat: "track" };
    for (const action of [{ type: "shuffle", state: true }, { type: "repeat", state: "track" }]) {
        assert.equal(confirmsPlaybackChange(action, 300, playback, 500), false);
        assert.equal(confirmsPlaybackChange(action, 300, result, 500), true);
    }
});

test("demo controls freeze, resume, advance and stop at the end of the queue", () => {
    const first = createDemo({
        mode: "demo", status: "playing", track: { title: "After the Rain" },
        progress_ms: 47_000, duration_ms: 213_000,
    }, 100);
    const paused = updateDemo(first, { type: "pause" }, 1100);
    const resumed = updateDemo(paused, { type: "play" }, 7100);
    assert.equal(resumed.playback.progress_ms, 48_000);
    assert.equal(resumed.observedAt, 7100);

    const second = updateDemo(resumed, { type: "ended" }, 172_100);
    assert.equal(second.playback.track.title, "Night Ferry");
    assert.equal(second.playback.progress_ms, 0);
    const shuffled = updateDemo(second, { type: "shuffle", state: true }, 172_200);
    assert.equal(updateDemo(shuffled, { type: "next" }, 172_300).playback.track.title, "After the Rain");
    const last = updateDemo(second, { type: "next" }, 172_400);
    const stopped = updateDemo(last, { type: "ended" }, 417_400);
    assert.equal(stopped.playback.status, "paused");
    assert.equal(stopped.playback.progress_ms, last.playback.duration_ms);

    for (const repeat of ["track", "context"]) {
        const enabled = updateDemo(last, { type: "repeat", state: repeat }, 172_500);
        const loop = updateDemo(enabled, { type: "ended" }, 417_400);
        assert.equal(loop.index, repeat === "track" ? 2 : 0);
        assert.equal(loop.playback.progress_ms, 0);
    }
});

test("seek confirmation compares position at observation time", () => {
    assert.equal(confirmsPlaybackChange(
        { type: "seek", positionMs: 12000 }, 300, { ...playback, progress_ms: 13200 }, 1500,
    ), true);
    assert.equal(confirmsPlaybackChange(
        { type: "seek", positionMs: 12000 }, 300, { ...playback, progress_ms: 3000 }, 1500,
    ), false);
});

test("fullscreen credits retain co-leads and format explicit features", () => {
    assert.deepEqual(formatTrackCredit("Needle (feat. Drake)", "Nicki Minaj", ["Nicki Minaj", "Drake"]), {
        credit: "Nicki Minaj ft Drake",
        song: "Needle",
    });
    assert.equal(formatTrackCredit("Song", "A", ["A", "B"]).credit, "A & B");
});
