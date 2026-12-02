import { expect, test } from "@playwright/test";

const artists = [
    { id: "a", name: "Morrowfield" },
    { id: "b", name: "Hollow Coast" },
    { id: "c", name: "The Lantern Hours" },
];

test("explores one artist and compares several with independent filters", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    let applied;
    await page.route((url) => url.pathname.startsWith("/api/observatory/"), async (route) => {
        const url = new URL(route.request().url());
        if (url.pathname.endsWith("/artists")) {
            await route.fulfill({ json: artists.filter(({ name }) =>
                name.toLowerCase().includes(url.searchParams.get("q").toLowerCase()),
            ) });
            return;
        }

        applied = url.searchParams;
        const selected = applied.getAll("artist");
        await route.fulfill({ json: {
            coverage_start: "2022-01-01",
            coverage_end: "2023-12-31",
            artists: artists.filter(({ id }) => selected.includes(id)).map((artist) => ({
                artist,
                listens: 9,
                trend: [{ month: "2023-01-01", listens: 9 }],
                songs: [{ id: "song", title: "Paper Moons", listens: 9 }],
                albums: [{ id: "album", title: "Tidal Maps", listens: 9 }],
            })),
        } });
    });

    await page.goto("/observatory");
    await expect(page.getByRole("heading", { name: "Choose an artist to explore" })).toBeVisible();
    const search = page.getByRole("searchbox", { name: "Find artists" });
    for (const artist of artists) {
        await search.fill(artist.name.slice(0, 5));
        await page.getByRole("button", { name: artist.name, exact: true }).click();
        await expect(page.getByRole("heading", { name: artist.name })).toBeVisible();
    }

    await page.getByLabel("Listening from").fill("2023-01-01");
    await page.getByLabel("Listening through").fill("2023-12-31");
    await page.getByLabel("First release year").fill("2022");
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect.poll(() => applied?.get("release_year")).toBe("2022");
    expect(applied.get("start")).toBe("2023-01-01");
    expect(applied.get("end")).toBe("2023-12-31");
    expect(applied.getAll("artist")).toHaveLength(3);

    await page.getByText("Monthly counts", { exact: true }).click();
    await expect(page.getByRole("table").getByRole("columnheader", { name: artists[2].name })).toBeVisible();
    await expect(page.getByText("Tidal Maps", { exact: true }).first()).toBeVisible();
    expect(await page.evaluate(() =>
        document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    )).toBe(true);

    await page.getByRole("button", { name: "Remove Morrowfield" }).click();
    await expect(page.getByRole("heading", { name: "Morrowfield" })).toHaveCount(0);
});
