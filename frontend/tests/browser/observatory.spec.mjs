import { expect, test } from "@playwright/test";

const artists = [
    { id: "a", name: "Morrowfield" },
    { id: "b", name: "Hollow Coast" },
    { id: "c", name: "The Lantern Hours" },
];
const songId = "0000000000000000000001";
const soloSongId = "0000000000000000000002";
const soundtrackId = "0000000000000000000003";

test("keeps the artist selection while switching from catalogue to imported history", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    let applied;
    await page.route((url) => url.pathname.startsWith("/api/observatory/kworb/"), async (route) => {
        const url = new URL(route.request().url());
        if (url.pathname.endsWith("/song-artists")) {
            const track = url.searchParams.get("track");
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
    }
    await expect(page.getByText("Tidal Maps", { exact: true }).first()).toBeVisible();
    const song = page.locator(".observatory-song").filter({ hasText: "Paper Moons" }).first();
    await expect(song.getByText("Paper Moons", { exact: true })).toBeVisible();
    await expect(song.getByText("Morrowfield ft Hollow Coast", { exact: true })).toBeVisible();
    const solo = page.locator(".observatory-song").filter({ hasText: "Amber Sky" }).first();
    await expect(solo.getByText("Morrowfield", { exact: true })).toBeVisible();
    const soundtrack = page.locator(".observatory-song").filter({ hasText: "Link Up" }).first();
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
    await page.goto("/observatory");
    await expect(page.getByRole("button", { name: "Catalogue snapshot", pressed: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Choose an artist to explore" })).toBeVisible();
    await page.getByRole("button", { name: "Find an artist" }).click();
    await expect(page.getByRole("searchbox", { name: "Find artists" })).toBeFocused();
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
    await expect(page.getByRole("heading", { name: "Checking Spotify release dates" })).toBeVisible();
    await expect(page.getByRole("progressbar", { name: "Morrowfield · 1 of 3 checked · 1 verified" })).toBeVisible();
    await page.getByLabel("Song release year").selectOption("2026");
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect(page.getByRole("heading", { name: "Checking Spotify release dates" })).toBeVisible();
    await expect(page.getByRole("heading", { name: /no verified spotify release matches/i })).toHaveCount(0);
    await expect(page.getByText("New song", { exact: true })).toBeVisible();
    await expect(page.getByRole("region", { name: "Spotify release coverage" })).toBeVisible();
    await expect(page.getByRole("progressbar", { name: "Morrowfield · 3 of 3 checked · 3 verified" })).toBeVisible();
    expect(filteredRequests).toBe(2);
});
