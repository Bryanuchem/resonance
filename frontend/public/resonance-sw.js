// Installability only; Resonance is served by its existing local backend.
// Never persist navigation responses, API data, Spotify tokens, or user history.
self.addEventListener("install", (event) => {
    event.waitUntil(self.skipWaiting());
});
self.addEventListener("activate", (event) => {
    event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
    const url = new URL(event.request.url);
    if (
        event.request.method === "GET" &&
        event.request.mode === "navigate" &&
        url.origin === self.location.origin &&
        url.pathname !== "/api" &&
        !url.pathname.startsWith("/api/")
    ) {
        event.respondWith(fetch(event.request, { cache: "no-store" }));
    }
    // All other requests (including API, artwork, scripts and auth) use normal
    // browser handling. No Cache Storage, offline data or background sync.
});
