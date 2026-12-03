import { expect, test } from "@playwright/test";

const artists = [
    { id: "a", name: "Morrowfield" },
    { id: "b", name: "Hollow Coast" },
    { id: "c", name: "The Lantern Hours" },
];
const songId = "0000000000000000000001";
const soloSongId = "0000000000000000000002";
const soundtrackId = "0000000000000000000003";

test("keeps the artist selection while switching between Kworb filters", async ({ page }) => {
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
        const chart = applied.get("view") === "chart";
        const selected = applied.getAll("artist");
        await route.fulfill({ json: {
            artists: artists.filter(({ id }) => selected.includes(id)).map((artist) => ({
                artist,
                streams: 9,
                daily: null,
                songs_as_of: chart ? null : "2026-12-01",
                albums_as_of: null,
                trend: chart ? [{ month: "2023-01-01", streams: 9 }] : [],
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
                albums: chart ? [] : [{ id: "album", title: "Tidal Maps", streams: 9, daily: 1 }],
                chart_tracks: 5,
                chart_indexed: 5,
                observed_tracks: 2,
                lead_streams: 6,
                feature_streams: 3,
                years: chart ? [
                    { year: 2023, streams: 9, songs: [{ id: "song", title: "Paper Moons", streams: 9 }] },
                    { year: 2024, streams: 5, songs: [{ id: "song", title: "Paper Moons", streams: 5 }] },
                ] : [],
            })),
        } });
    });

    await page.goto("/observatory");
    expect((await page.getByRole("button", { name: "Chart history" }).boundingBox()).height).toBeLessThan(60);
    const search = page.getByRole("searchbox", { name: "Find artists" });
    for (const artist of artists) {
        await search.fill(artist.name.slice(0, 5));
        await page.getByRole("button", { name: artist.name, exact: true }).click();
        await expect(page.getByRole("heading", { name: artist.name, level: 3 })).toBeVisible();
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

    await page.getByRole("button", { name: "Chart history" }).click();
    await page.getByLabel("Chart from").fill("2023-01-01");
    await page.getByLabel("Chart through").fill("2023-12-31");
    await page.getByLabel("Market").selectOption("NG");
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect.poll(() => applied?.get("market")).toBe("NG");
    expect(applied.get("start")).toBe("2023-01-01");
    expect(applied.get("end")).toBe("2023-12-31");
    expect(applied.has("release_year")).toBe(false);
    expect(applied.getAll("artist")).toHaveLength(3);
    await expect(page.getByRole("heading", { name: "Lead vs featured chart streams" })).toBeVisible();
    await expect(page.getByText("Spotify Top 200 chart streams only", { exact: true })).toBeVisible();
    await expect(page.locator(".observatory-credit-grid svg")).toHaveCount(3);
    await expect(page.getByRole("heading", { name: "Chart streams by calendar year" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Highest-streamed chart tracks" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Chart index coverage" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Top songs by calendar year" })).toBeVisible();
    await page.getByText("Monthly counts", { exact: true }).click();
    await expect(page.getByRole("table").getByRole("columnheader", { name: artists[2].name })).toBeVisible();
    expect(await page.evaluate(() =>
        document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    )).toBe(true);
    await page.setViewportSize({ width: 1600, height: 900 });
    const charts = await page.locator(".observatory-visual-grid").evaluate((grid) => {
        const panels = [...grid.querySelectorAll(":scope > .observatory-visual")];
        return {
            grid: grid.getBoundingClientRect().width,
            occupied: panels.reduce((width, card) => width + card.getBoundingClientRect().width, 0),
        };
    });
    expect(charts.occupied / charts.grid).toBeGreaterThan(0.95);
});

test("uses an empty report instead of charts when Kworb publishes no counts", async ({ page }) => {
    await page.route((url) => url.pathname.startsWith("/api/observatory/kworb/"), async (route) => {
        const url = new URL(route.request().url());
        if (url.pathname.endsWith("/artists")) {
            await route.fulfill({ json: [artists[0]] });
            return;
        }
        await route.fulfill({ json: { artists: [{
            artist: artists[0],
            streams: null,
            daily: null,
            songs: [],
            albums: [],
            trend: [],
            chart_tracks: 2,
            chart_indexed: 2,
            observed_tracks: 0,
            observed_chart_dates: 0,
        }] } });
    });
    await page.goto("/observatory");
    await page.getByRole("button", { name: "Chart history" }).click();
    await page.getByRole("searchbox", { name: "Find artists" }).fill(artists[0].name);
    await page.getByRole("button", { name: artists[0].name, exact: true }).click();
    await expect(page.getByRole("heading", { name: "No Top 200 chart counts in this selection" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Key metrics" })).toHaveCount(0);
    await page.getByRole("button", { name: "Change market" }).click();
    await expect(page.getByRole("combobox", { name: "Market", exact: true })).toBeFocused();
});
