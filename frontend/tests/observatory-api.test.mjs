import assert from "node:assert/strict";
import test from "node:test";

import { findArtists, loadSources } from "../src/api/observatory.ts";

test("source requests omit an empty query while artist searches retain their parameters", async (t) => {
    const requests = [];
    const signal = new AbortController().signal;
    t.mock.method(globalThis, "fetch", async (url, options) => {
        requests.push({ url, options });
        return new Response(JSON.stringify([]));
    });
    await loadSources(signal);
    await findArtists("Hollow Coast", signal, true);
    assert.deepEqual(requests, [
        { url: "/api/observatory/kworb/sources", options: { signal, cache: "no-store" } },
        { url: "/api/observatory/kworb/artists?q=Hollow+Coast&view=history", options: { signal, cache: "no-store" } },
    ]);
});
