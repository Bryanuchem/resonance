import { expect, test } from "@playwright/test";

test("fictional music map, relationship filters and recording credits work offline", async ({ page }) => {
    const calls = [];
    await page.route("**/api/music-universe/**", (route) => {
        calls.push(route.request().url());
        return route.abort();
    });
    await page.setViewportSize({ width: 390, height: 860 });
    await page.goto("/music-universe");
    await expect(page.getByText("Fictional demo")).toBeVisible();
    await page.getByRole("button", { name: "Explore Hollow Coast on the map" }).click();
    await expect(page.getByRole("heading", { name: "Hollow Coast" })).toBeVisible();
    await page.getByRole("button", { name: "← Back" }).click();
    await page.getByLabel("Filter connections").selectOption("Relationships");
    await expect(page.getByRole("heading", { name: "Connections (2)" })).toBeVisible();
    await page.getByLabel("Release type").selectOption("Album");
    await page.locator("summary").filter({ hasText: "Tidal Maps" }).click();
    await expect(page.getByText("Amber Sky")).toBeVisible();
    await page.getByLabel("Credits for Amber Sky").click();
    await expect(page.getByText("No artist roles listed.")).toBeVisible();
    await page.getByLabel("Credits for Paper Moons").click();
    const credits = page.locator(".universe-roles").filter({ hasText: "Paper Moons" });
    await expect(credits.locator("dt")).toHaveText(["producer", "instrument (piano)", "writer"]);
    await credits.getByRole("button", { name: "Fern Atlas" }).click();
    await expect(page.getByRole("heading", { name: "Fern Atlas" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(calls).toEqual([]);
});

test("lets listeners choose a MusicBrainz identity and explore shared credits", async ({ page }) => {
    let lookups = 0;
    const artist = { id: "a", name: "Test Artist", description: "Group" };
    const guest = { id: "b", name: "Guest Artist", description: "" };
    const group = { id: "c", title: "Glow", date: "2024", kind: "Single", artists: [artist, guest] };
    await page.route("**/api/music-universe/**", async (route) => {
        const url = new URL(route.request().url());
        if (url.pathname.endsWith("/artists")) {
            await route.fulfill({ json: [artist, { ...artist, id: "d", description: "Person" }] });
        } else if (url.pathname.endsWith("/release-groups/c")) {
            const track = { id: "recording-id", title: "Glow", artists: [artist] };
            const release = { ...group, labels: [], recordings: [track] };
            await route.fulfill({ json: { total: 1, releases: [release] } });
        } else if (url.pathname.endsWith("/recordings/recording-id/credits")) {
            lookups++;
            await route.fulfill({ json: {
                recording: { id: "recording-id", title: "Glow", credits: [] },
                works: [{ id: "work-id", title: "Glow", credits: [{ artist: guest, label: "writer" }] }],
            } });
        } else {
            await route.fulfill({ json: {
                artist: url.pathname.endsWith("/a") ? artist : guest,
                relationships: [],
                total: 1,
                groups: [group],
            } });
        }
    });
    await page.goto("/music-universe");
    await page.getByLabel("Search MusicBrainz for an artist").fill("Test Artist");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await page.getByRole("button", { name: /Test Artist.*Group/ }).click();
    await expect(page.getByText("Fictional demo")).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Artist on MusicBrainz/ }))
        .toHaveAttribute("href", "https://musicbrainz.org/artist/a");
    await page.locator("summary").filter({ hasText: "Glow" }).click();
    await expect(page.getByLabel("Credits for Glow")).toBeVisible();
    expect(lookups).toBe(0);
    await page.getByLabel("Credits for Glow").click();
    await expect(page.locator(".universe-roles dt")).toHaveText("writer");
    await expect(page.locator(".universe-roles a").last())
        .toHaveAttribute("href", "https://musicbrainz.org/work/work-id");
    expect(lookups).toBe(1);
    await page.getByRole("button", { name: /Guest Artist.*Shared credit on Glow/ }).click();
    await expect(page.getByRole("heading", { name: "Guest Artist" })).toBeVisible();
});
