import { expect, test } from "@playwright/test";

const listen = {
    ended_at: "2025-12-02T21:00:00Z",
    title: "Night Ferry",
    artist: "Morrowfield",
    album: null,
    played_ms: 120000,
    skipped: false,
};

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
                    artists: [{ label: listen.artist, played_ms: 120000 }],
                    tracks: [{ label: listen.title, played_ms: 120000 }],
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
    await expect(page.getByRole("meter")).toHaveAttribute("value", "120000");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
