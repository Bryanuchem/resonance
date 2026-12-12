import { expect, test } from "@playwright/test";

const listen = {
    ended_at: "2025-12-02T21:00:00Z",
    title: "Night Ferry",
    artist: "Morrowfield",
    album: null,
    played_ms: 120000,
    skipped: false,
};

test("requires confirmation and keeps deleted plays out until imports resume", async ({ page }) => {
    let revision = 1;
    let paused = false;
    let deletes = 0;
    await page.route("**/api/time-capsule/**", async (route) => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.pathname.endsWith("/history") && request.method() === "DELETE") {
            expect(request.headers()["x-resonance-action"]).toBe("history-clear");
            expect(request.postDataJSON()).toEqual({ revision: 1, confirmation: "DELETE HISTORY" });
            deletes++;
            paused = true;
            revision++;
            return route.fulfill({ status: 204 });
        }
        if (url.pathname.endsWith("/imports/resume")) {
            expect(request.headers()["x-resonance-action"]).toBe("history-resume");
            expect(url.searchParams.get("revision")).toBe("2");
            paused = false;
            revision++;
            return route.fulfill({ status: 204 });
        }
        return route.fulfill({ json: {
            revision,
            imports_paused: paused,
            first_day: deletes ? null : "2025-12-02",
            last_day: deletes ? null : "2025-12-02",
            nearby_day: null,
            memories: [],
            reports: [],
        } });
    });

    await page.goto("/time-capsule");
    await page.getByText("Data controls", { exact: true }).click();
    await expect(page.getByRole("button", { name: "Export plays" })).toBeEnabled();
    const open = page.getByRole("button", { name: "Clear local history" });
    const confirm = page.getByRole("button", { name: "Delete history and pause imports" });
    const field = page.getByLabel("Type DELETE HISTORY to confirm");
    await open.click();
    await field.fill("DELETE");
    await expect(confirm).toBeDisabled();
    await page.getByRole("button", { name: "Cancel" }).click();
    await open.click();
    await expect(field).toHaveValue("");
    expect(deletes).toBe(0);
    await field.fill("DELETE HISTORY");
    await confirm.click();
    await expect(page.getByRole("heading", { name: "Imports are paused" })).toBeVisible();
    await expect(page.getByText("Import inbox", { exact: true })).toHaveCount(0);
    expect(deletes).toBe(1);
    await page.getByRole("button", { name: "Resume imports" }).click();
    await expect(page.getByText("Your listening history starts with an import")).toBeVisible();
    expect(paused).toBe(false);
});

test("opens on memories and updates history after inbox review", async ({ page }) => {
    let imported = false;
    let scanCount = 0;
    const report = {
        id: "a".repeat(64),
        filename: "spotify-history.zip",
        status: "review",
        imported: 0,
        duplicates: 0,
        rejected: 1,
        can_import_valid: true,
        issue: "One record could not be validated.",
    };

    await page.route("**/api/time-capsule/**", async (route) => {
        const url = new URL(route.request().url());
        if (url.pathname.endsWith("/imports/scan")) {
            expect(route.request().headers()["x-resonance-action"]).toBe("history-import");
            scanCount++;
            if (url.searchParams.has("review")) imported = true;
            await route.fulfill({ status: 204 });
        } else if (url.pathname.endsWith("/history")) {
            expect(url.searchParams.get("start")).toBe("2025-12-02");
            expect(url.searchParams.get("end")).toBe("2025-12-02");
            await route.fulfill({
                json: {
                    streams: 1,
                    played_ms: 120000,
                    offset: 0,
                    listens: [listen],
                    months: [{ label: "2025-12", played_ms: 120000 }],
                    activity: [{ day: "2025-12-02", hour: 21, artist: null, plays: 1, played_ms: 120000 }],
                    artists: [{ label: listen.artist, played_ms: 120000, plays: 1 }],
                    tracks: [{ label: listen.title, played_ms: 120000, plays: 1 }],
                    albums: [{ label: "Unknown album", played_ms: 120000, plays: 1 }],
                },
            });
        } else {
            const showMemory = imported && url.searchParams.get("day").endsWith("-12-02");
            await route.fulfill({
                json: {
                    first_day: imported ? "2025-12-02" : null,
                    last_day: imported ? "2025-12-02" : null,
                    nearby_day: imported && !showMemory ? "2025-12-02" : null,
                    memories: showMemory ? [{
                        day: "2025-12-02",
                        streams: 1,
                        played_ms: 120000,
                        highlight: listen,
                        highlight_plays: 1,
                        highlight_played_ms: listen.played_ms,
                    }] : [],
                    reports: imported
                        ? [{ ...report, status: "imported", imported: 1, can_import_valid: false, issue: null }]
                        : scanCount ? [report] : [],
                },
            });
        }
    });

    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto("/time-capsule");
    await expect(page.getByText("On This Day", { exact: true })).toBeVisible();
    await expect(page.getByText("Your listening history starts with an import")).toBeVisible();
    await page.getByLabel("Pick a date").fill("2026-12-02");
    await page.getByText("Import inbox", { exact: true }).click();
    await page.getByRole("button", { name: "Scan inbox" }).click();
    await expect(page.getByText(report.issue)).toBeVisible();
    await page.getByRole("button", { name: "Import valid rows" }).click();
    await expect(page.getByRole("heading", { name: listen.title })).toBeVisible();
    await page.getByRole("button", { name: "View day" }).click();
    await expect(page.getByRole("heading", { name: "Full History" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Listening timeline" })).toBeVisible();
    await expect(page.getByRole("img", { name: "Listening time by hour" })).toBeVisible();
    await page.getByText("Listening totals by hour").click();
    await expect(page.getByRole("row")).toHaveCount(25);
    await expect(page.getByRole("row", { name: "21:00 2 min" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("compares artists over time and switches from songs to album rankings", async ({ page }) => {
    const names = ["Morrowfield", "Hollow Coast"];
    const artists = [
        { label: names[0], played_ms: 120000, plays: 1 },
        { label: names[1], played_ms: 60000, plays: 3 },
    ];
    const tracks = artists.map((item, index) => ({
        ...item, title: ["Night Ferry", "Blue Light"][index], artist: item.label,
    }));
    await page.route("**/api/time-capsule/**", async (route) => {
        const url = new URL(route.request().url());
        if (!url.pathname.endsWith("/history")) {
            return route.fulfill({ json: { memories: [], reports: [] } });
        }
        const compared = url.searchParams.has("compare");
        if (compared) {
            expect(url.searchParams.get("artist")).toBe(names[0]);
            expect(url.searchParams.get("compare")).toBe(names[1]);
        }
        await route.fulfill({
            json: {
                streams: 4,
                played_ms: 180000,
                offset: 0,
                listens: [listen],
                available_artists: names,
                artists,
                tracks,
                albums: [{ label: "Blue Windows", played_ms: 180000, plays: 4 }],
                activity: artists.map((item, index) => ({
                    ...item,
                    day: ["2024-12-02", "2025-12-02"][index],
                    artist: compared ? item.label : null,
                    hour: null,
                })),
            },
        });
    });

    await page.goto("/time-capsule");
    await page.getByRole("button", { name: "Full History" }).click();
    await expect(page.getByRole("heading", { name: "Artists · 2" })).toBeVisible();
    await page.getByLabel("Artist", { exact: true }).fill("morrowfield");
    await page.getByLabel("Compare with").fill(names[1]);
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect(page.getByText("66.7% of their combined listening time")).toBeVisible();
    await expect(page.getByRole("img", { name: "Listening time by month for Morrowfield and Hollow Coast" }))
        .toBeVisible();
    await page.getByText("Listening totals by month").click();
    await expect(page.getByRole("row")).toHaveCount(14);
    await page.getByLabel("Group by").selectOption("Year");
    await expect(page.getByRole("row", { name: "2024 2 min 0 sec" })).toBeVisible();
    await expect(page.getByRole("row", { name: "2025 0 sec 1 min" })).toBeVisible();
    await page.getByRole("button", { name: "Show albums" }).click();
    await expect(page.getByText("Blue Windows")).toBeVisible();
    await page.getByLabel("Rank by").selectOption("plays");
    const songs = page.getByRole("region", { name: "Rankings" }).getByRole("list").last();
    await expect(songs.getByRole("listitem").first()).toContainText("Blue Light");
    await page.setViewportSize({ width: 375, height: 800 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
        .toBe(true);
});
