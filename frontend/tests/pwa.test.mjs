import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const read = (name) => readFileSync(new URL(name, import.meta.url));

test("the main app has an install manifest and icons with their advertised dimensions", () => {
    const html = read("../index.html").toString();
    const manifest = JSON.parse(read("../public/resonance.webmanifest"));
    assert.match(html, /rel="manifest" href="\/resonance.webmanifest"/);
    assert.match(html, /rel="apple-touch-icon" sizes="180x180"/);
    assert.equal(manifest.name, "Resonance");
    assert.equal(manifest.start_url, "/");
    assert.equal(manifest.scope, "/");
    assert.equal(manifest.display, "standalone");
    assert.ok(manifest.icons.some((icon) => icon.purpose === "maskable"));
    for (const icon of manifest.icons) {
        const png = read("../public" + icon.src);
        const [width, height] = icon.sizes.split("x").map(Number);
        assert.equal(png.readUInt32BE(16), width);
        assert.equal(png.readUInt32BE(20), height);
    }
    const apple = read("../public/icons/apple-touch-icon.png");
    assert.equal(apple.readUInt32BE(16), 180);
    assert.equal(apple.readUInt32BE(20), 180);
    assert.doesNotMatch(read("../standalone.html").toString(), /rel="manifest"/);
});

test("install worker intercepts only same-origin non-API navigations without cache", async () => {
    const handlers = {};
    const fetches = [];
    const self = {
        addEventListener: (name, handler) => { handlers[name] = handler; },
        location: { origin: "http://127.0.0.1:5173" },
        clients: { claim: () => Promise.resolve() },
        skipWaiting: () => Promise.resolve(),
    };
    vm.runInNewContext(read("../public/resonance-sw.js").toString(), {
        self, URL, fetch: (request, options) => {
            fetches.push([request, options]);
            return Promise.resolve("network response");
        },
    });
    const navigate = { method: "GET", mode: "navigate", url: self.location.origin + "/time-capsule" };
    let response;
    handlers.fetch({ request: navigate, respondWith: (value) => { response = value; } });
    assert.equal(await response, "network response");
    assert.equal(fetches[0][1].cache, "no-store");
    for (const request of [
        { ...navigate, url: self.location.origin + "/api" },
        { ...navigate, url: self.location.origin + "/api/history" },
        { ...navigate, url: "https://example.com/private" },
        { ...navigate, method: "POST" },
        { ...navigate, mode: "cors", url: self.location.origin + "/api/auth/spotify/status" },
        { ...navigate, mode: "no-cors", url: self.location.origin + "/icons/icon-192.png" },
    ]) {
        handlers.fetch({ request, respondWith: () => assert.fail("worker intercepted non-navigation or API") });
    }
    assert.equal(fetches.length, 1);
});
