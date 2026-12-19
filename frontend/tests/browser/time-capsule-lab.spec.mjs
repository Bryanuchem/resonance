import { expect, test } from "@playwright/test";

test("fictional demo drills down from a fixed-cohort yearly chart", async ({ page }) => {
    const artist = {
        artist: "Morrowfield",
        title: null,
        rank: 1,
        all_time_rank_time: 1,
        all_time_rank_plays: 2,
        played_ms: 120000,
        plays: 2,
    };
    const song = { ...artist, title: "Night Ferry" };
    const stats = {
        played_ms: 120000,
        plays: 2,
        active_days: 2,
        longest_streak: 1,
        peak_day: "2025-01-02",
        skips: 0,
        known_skip: 1,
        first_seen_ms: 60000,
        repeat_ms: 60000,
        top_five_ms: 120000,
    };
    const entityUrls = [];
    await page.route("**/api/time-capsule/**", async (route) => {
        const url = new URL(route.request().url());
        if (url.pathname.endsWith("/insights/entity")) {
            entityUrls.push(url);
            return route.fulfill({
                json: {
                    entry: url.searchParams.has("title") ? song : artist,
                    first_seen: "2023-01-02",
                    last_seen: "2025-01-02",
                    active_days: 1,
                    active_months: 1,
                    peak_day: "2025-01-02",
                    peak_day_plays: 1,
                    peak_month: "2025-01",
                    peak_month_plays: 1,
                    peak_month_share: 1,
                    largest_gap_days: 0,
                    artist_share: 1,
                    artist_rank: 1,
                    songs: [song],
                    albums: [{ title: "Blue Windows", played_ms: 120000, plays: 2 }],
                    months: [{ month: "2025-01", played_ms: 120000, plays: 2 }],
                },
            });
        }
        if (url.pathname.endsWith("/insights/plays"))
            return route.fulfill({ json: { listens: [], total: 0, offset: 0 } });
        if (url.pathname.endsWith("/insights")) {
            const demo = url.searchParams.has("demo");
            const line = { years: [60000, 60000], months: [60000, 60000] };
            return route.fulfill({
                json: {
                    first_day: "2023-01-02",
                    last_day: "2025-01-02",
                    range_start: "2023-01-02",
                    range_end: "2025-01-02",
                    stats: demo ? stats : { ...stats, plays: 0 },
                    heatmap: Array.from({ length: 7 }, () => Array(24).fill(0)),
                    artists: [artist],
                    songs: [song],
                    shelves: { on_repeat: [], long_time: [], rediscovered: [] },
                    trend: {
                        years: ["2023", "2025"],
                        months: ["2023-01", "2025-01"],
                        artists: [{ ...artist, ...line }],
                        songs: [{ ...song, ...line }],
                    },
                    comparison: null,
                },
            });
        }
        return route.fulfill({
            json: {
                first_day: "2020-01-01",
                last_day: "2024-05-08",
                memories: [],
                reports: [],
            },
        });
    });
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto("/time-capsule");
    await page.getByRole("button", { name: "Listening Lab", exact: true }).click();
    await expect(page.getByText("History through", { exact: false })).toBeVisible();
    await page.getByRole("button", { name: "Try fictional demo" }).click();
    await expect(page.getByText("History through", { exact: false })).toHaveCount(0);
    await expect(page.getByText("Data controls", { exact: true })).toHaveCount(0);
    await expect(
        page.getByText("Fictional demo. Your imported history is not shown or changed."),
    ).toBeVisible();
    await expect(page.getByRole("img", { name: "Top 10 artists line chart by year" })).toBeVisible();
    const heatmap = page.locator(".lab-heatmap");
    for (const width of [320, 393, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await expect(heatmap.getByRole("button")).toHaveCount(168);
        await expect.poll(() => heatmap.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
    await page.setViewportSize({ width: 375, height: 800 });
    await page.getByRole("button", { name: "Explore 2025 by month" }).first().click();
    await expect(page.getByRole("img", { name: "Top 10 artists line chart by month" })).toBeVisible();
    await page.getByRole("button", { name: "Artists", exact: true }).click();
    await page.locator(".lab-catalog").getByRole("button", { name: "Morrowfield", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Songs by Morrowfield" })).toBeVisible();
    await page.getByRole("button", { name: /Night Ferry Morrowfield/ }).click();
    await expect(page.getByText("Share of artist time")).toBeVisible();
    const entityUrl = entityUrls.find((url) => url.searchParams.get("title") === "Night Ferry");
    expect(entityUrl).toBeDefined();
    expect(entityUrl.searchParams.get("demo")).toBe("true");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
