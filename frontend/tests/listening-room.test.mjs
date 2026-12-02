import assert from "node:assert/strict";
import test from "node:test";

import { confirmsPlaybackChange } from "../src/utils/playbackConfirmation.ts";
import { formatTrackCredit } from "../src/utils/trackCredit.ts";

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
