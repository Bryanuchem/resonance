import { expect, test } from "@playwright/test";

const artists = [
    { id: "a", name: "Morrowfield" },
    { id: "b", name: "Hollow Coast" },
    { id: "c", name: "The Lantern Hours" },
];
const songId = "0000000000000000000001";
const soloSongId = "0000000000000000000002";
const soundtrackId = "0000000000000000000003";
const featureId = "0000000000000000000004";

const sourcesPath = (url) => url.pathname === "/api/observatory/kworb/sources";

// Browser CI runs the frontend only. Keep the default source lookup isolated
// from the backend; individual scenarios can override this response.
test.beforeEach(async ({ page }) => {
    await page.route(sourcesPath, (route) =>
        route.fulfill({ json: { snapshot: "kworb", history: "local", examples: [] } }),
    );
});

test("keeps the artist selection while switching from catalogue to imported history", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    let applied;
    await page.route((url) => url.pathname.startsWith("/api/observatory/kworb/"), async (route) => {
        const url = new URL(route.request().url());
        if (url.pathname.endsWith("/sources")) {
            await route.fulfill({ json: { snapshot: "kworb", history: "local", examples: [] } });
            return;
        }
        if (url.pathname.endsWith("/song-artists")) {
            const track = url.searchParams.get("track");
            if (track === featureId) {
                await route.fulfill({ json: ["Bad Bunny", "Drake"] });
                return;
            }
            await route.fulfill({
                json: track === soloSongId
                    ? ["Morrowfield"]
                    : track === soundtrackId
                        ? ["Metro Boomin", "Don Toliver", "Wizkid", "BEAM", "Toian"]
                        : ["Morrowfield", "Hollow Coast"],
            });
            return;
        }
        if (url.pathname.endsWith("/artists")) {
            await route.fulfill({ json: artists.filter(({ name }) =>
                name.toLowerCase().includes(url.searchParams.get("q").toLowerCase()),
            ) });
            return;
        }
        applied = url.searchParams;
        const history = applied.get("view") === "history";
        const selected = applied.getAll("artist");
        await route.fulfill({ json: {
            artists: artists.filter(({ id }) => selected.includes(id)).map((artist) => ({
                artist,
                streams: 9,
                daily: null,
                songs_as_of: history ? null : "2026-12-01",
                albums_as_of: null,
                trend: history ? [{ month: "2023-01-01", streams: 9 }] : [],
                songs: [
                    { id: songId, title: "* Paper Moons (feat. Hollow Coast)", streams: 9, daily: 1 },
                    { id: soloSongId, title: "Amber Sky", streams: 6, daily: 1 },
                    { id: featureId, title: "* MIA", streams: 5, daily: 1 },
                    {
                        id: soundtrackId,
                        title: "* Link Up (Metro Boomin & Don Toliver, Wizkid feat. BEAM & Toian) - Spider-Verse Remix (Spider-Man: A",
                        streams: 5,
                        daily: 1,
                    },
                ],
                albums: [{ id: "album", title: "Tidal Maps", streams: 9, daily: 1 }],
            })),
        } });
    });

    await page.goto("/observatory");
    await expect(page.getByRole("button", { name: "Chart history", exact: true })).toHaveCount(0);
    const search = page.getByRole("searchbox", { name: "Find artists" });
    for (const artist of artists) {
        await search.fill(artist.name.slice(0, 5));
        await page.getByRole("button", { name: artist.name, exact: true }).click();
        const rankings = page.getByRole("region", { name: "Catalogue rankings" });
        await expect(rankings.getByRole("heading", { name: artist.name, level: 3 })).toBeVisible();
        await expect(page.locator(".observatory-small-chart svg path").first()).toBeAttached();
        await expect(page.getByText(/Chart unavailable/)).toHaveCount(0);
    }
    await expect(page.getByText("Tidal Maps", { exact: true }).first()).toBeVisible();
    const song = page.locator(".observatory-song").filter({ hasText: "Paper Moons" }).first();
    await song.scrollIntoViewIfNeeded();
    await expect(song.getByText("Paper Moons", { exact: true })).toBeVisible();
    await expect(song.getByText("Morrowfield ft Hollow Coast", { exact: true })).toBeVisible();
    const solo = page.locator(".observatory-song").filter({ hasText: "Amber Sky" }).first();
    await solo.scrollIntoViewIfNeeded();
    await expect(solo.getByText("Morrowfield", { exact: true })).toBeVisible();
    const feature = page.locator(".observatory-song").filter({ hasText: "MIA" }).first();
    await feature.scrollIntoViewIfNeeded();
    await expect(feature.getByText("Bad Bunny ft Drake", { exact: true })).toBeVisible();
    const soundtrack = page.locator(".observatory-song").filter({ hasText: "Link Up" }).first();
    await soundtrack.scrollIntoViewIfNeeded();
    await expect(soundtrack.getByText("Link Up", { exact: true })).toBeVisible();
    await expect(soundtrack.getByText("Metro Boomin, Don Toliver & Wizkid ft BEAM & Toian")).toBeVisible();
    await page.getByLabel("Song release year").selectOption("2022");
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect.poll(() => applied?.get("release_year")).toBe("2022");
    expect(applied.has("start")).toBe(false);

    await page.getByRole("button", { name: "Imported stream history" }).click();
    await page.getByLabel("Streams from").fill("2023-01-01");
    await page.getByLabel("Streams through").fill("2023-12-31");
    await page.getByLabel("Song release year").selectOption("2022");
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect.poll(() => applied?.get("release_year")).toBe("2022");
    expect(applied.get("view")).toBe("history");
    expect(applied.get("start")).toBe("2023-01-01");
    expect(applied.get("end")).toBe("2023-12-31");
    expect(applied.getAll("artist")).toHaveLength(3);
    await page.getByText("Monthly counts", { exact: true }).click();
    await expect(page.getByRole("table").getByRole("columnheader", { name: artists[2].name })).toBeVisible();
    expect(await page.evaluate(() =>
        document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    )).toBe(true);
});

test("opens on the catalogue and guides users to artist search", async ({ page }) => {
    await page.route(sourcesPath, (route) =>
        route.fulfill({ json: { snapshot: "fictional", history: "fictional", examples: artists } }),
    );
    await page.goto("/observatory");
    await expect(page.getByRole("button", { name: "Compare Morrowfield and Hollow Coast" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Catalogue snapshot", pressed: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Choose an artist to explore" })).toBeVisible();
    await page.getByRole("button", { name: "Find an artist" }).click();
    await expect(page.getByRole("searchbox", { name: "Find artists" })).toBeFocused();
});

test("reports missing coverage when only part of the selection has history", async ({ page }) => {
    await page.route(sourcesPath, (route) =>
        route.fulfill({ json: { snapshot: "fictional", history: "local", examples: artists } }),
    );
    await page.route("**/api/observatory/kworb/comparison?*", (route) => {
        const history = new URL(route.request().url()).searchParams.get("view") === "history";
        const selection = artists.slice(0, history ? 1 : 2);
        return route.fulfill({ json: {
            source: history ? "local" : "fictional",
            artists: selection.map((artist) => ({
                artist, streams: 40, daily: 10, trend: [], songs: [], albums: [],
            })),
        } });
    });
    await page.goto("/observatory");
    await page.getByRole("button", { name: /Compare Morrowfield/ }).click();
    await expect(page.getByRole("heading", { name: "Artist comparison" })).toBeVisible();
    await page.getByRole("button", { name: "Imported stream history" }).click();
    await expect(page.getByText(/Hollow Coast · No match in this export/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Lead streams" })).toHaveCount(0);
});

test("gives a retry time instead of treating rate limits as empty results", async ({ page }) => {
    await page.route("**/api/observatory/kworb/artists?*", (route) => route.fulfill({
        status: 429,
        headers: { "Retry-After": "300" },
        json: { detail: "Spotify search is paused." },
    }));
    await page.goto("/observatory");
    await page.getByRole("searchbox").fill("kidd c");
    await expect(page.getByRole("alert")).toContainText("Spotify search is paused. Retry after");
    await expect(page.getByText(/No match/)).toHaveCount(0);
});

test("refreshes the release year results when indexing completes", async ({ page }) => {
    let filteredRequests = 0;
    await page.route("**/api/observatory/kworb/artists?*", (route) =>
        route.fulfill({ json: [artists[0]] }),
    );
    await page.route("**/api/observatory/kworb/comparison?*", async (route) => {
        const year = new URL(route.request().url()).searchParams.get("release_year");
        if (year) filteredRequests += 1;
        const indexing = filteredRequests < 2;
        await route.fulfill({ json: {
            indexing,
            artists: [{
                artist: artists[0], streams: indexing ? null : 42,
                trend: [], albums: [], daily: null,
                release_tracks_total: 3,
                release_tracks_pending: indexing ? 2 : 0,
                undated_tracks: indexing ? 2 : 0,
                songs: indexing ? [] : [{
                    id: songId, title: "New song", streams: 42, daily: null, release_date: "2026-03-04",
                }],
            }],
        } });
    });
    await page.route("**/api/observatory/kworb/song-artists?*", (route) =>
        route.fulfill({ json: [artists[0].name] }),
    );

    await page.goto("/observatory");
    await page.getByRole("searchbox", { name: "Find artists" }).fill(artists[0].name);
    await page.getByRole("button", { name: artists[0].name, exact: true }).click();
    await page.getByRole("button", { name: /Release coverage/ }).click();
    await expect(page.getByRole("heading", { name: "Checking Spotify release dates" })).toBeVisible();
    await expect(page.getByRole("progressbar", { name: "Morrowfield · 1 of 3 checked · 1 verified" })).toBeVisible();
    await page.getByLabel("Song release year").selectOption("2026");
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect(page.getByRole("heading", { name: "Checking 2026 releases" })).toBeVisible();
    await page.getByRole("button", { name: /Release coverage/ }).click();
    await expect(page.getByRole("heading", { name: "Checking Spotify release dates" })).toBeVisible();
    await expect(page.getByRole("heading", { name: /no verified spotify release matches/i })).toHaveCount(0);
    await expect(page.getByText("New song", { exact: true })).toBeVisible();
    await expect(page.getByRole("region", { name: "Spotify release coverage" })).toBeVisible();
    await expect(page.getByRole("progressbar", { name: "Morrowfield · 3 of 3 checked · 3 verified" })).toBeVisible();
    expect(filteredRequests).toBe(2);
});
