import { expect, test } from "@playwright/test";

test("playlist drafts support sequencing, notes, undo and version restore across reloads", async ({ page }) => {
    await page.goto("/playlist-studio");
    const button = (name) => page.getByRole("button", { name, exact: true });
    const sequence = page.getByRole("list", { name: "Track sequence" });
    const opener = sequence.getByRole("listitem").first();
    await expect(opener).toContainText("Night Ferry");
    for (const width of [1440, 390, 900, 1240]) {
        await page.setViewportSize({ width, height: 900 });
        expect(await page.evaluate(() =>
            document.documentElement.scrollWidth > document.documentElement.clientWidth,
        )).toBe(false);
    }
    await button("Move Night Ferry down").click();
    await expect(opener).toContainText("Open Window");
    await button("Undo").click();
    await expect(opener).toContainText("Night Ferry");
    await button("Redo").click();
    await button("Edit Open Window").click();
    await page.getByLabel("Section or note").fill("Side A");
    await button("Save note").click();
    await button("Save version").click();
    await button("Candidates").click();
    await button("Add Blue Windows").click();
    await expect(sequence.getByRole("listitem")).toHaveCount(6);
    await page.reload();
    await expect(opener).toContainText("Side A");
    await button("Compare").click();
    await button("Restore version").click();
    await expect(sequence.getByRole("listitem")).toHaveCount(5);
    await button("Undo").click();
    await expect(sequence.getByRole("listitem")).toHaveCount(6);
    await button("+ New draft").click();
    await page.getByLabel("Draft name").fill("Open road");
    await button("Save").click();
    await page.getByLabel("Track title").fill("Night Drive");
    await page.getByLabel("Artist", { exact: true }).fill("June Static");
    await button("Add to sequence").click();
    await expect(opener).toContainText("Night Drive");
    await button("Compare").click();
    await expect(page.getByRole("list", { name: "Reference sequence" })).toContainText("Open Window");
    await expect(page.getByRole("combobox", { name: "Active draft" }).locator("option")).toHaveCount(2);
});

test("Spotify imports all pages, reports skipped items and only publishes after review", async ({ page }) => {
    const imported = [];
    const posts = [];
    const tracks = ["Night Ferry", "Half Light"].map((title, index) => ({
        kind: "track",
        title,
        subtitle: "June Static",
        playable: true,
        uri: "spotify:track:" + String(index + 1).repeat(22),
    }));
    const playlist = {
        kind: "playlist",
        title: "Sea change",
        uri: "spotify:playlist:" + "X".repeat(22),
    };
    await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
        const request = route.request();
        const { pathname, searchParams } = new URL(request.url());
        const reply = (json) => route.fulfill({ json });
        if (pathname.endsWith("/spotify/status")) {
            return reply({ connected: true, can_publish: true, configured: true });
        }
        if (pathname.endsWith("/music")) {
            const items = searchParams.get("source") === "playlists" ? [playlist] : tracks;
            return reply({ items, next_offset: null });
        }
        if (pathname.endsWith("/music/playlist")) {
            const offset = Number(searchParams.get("offset"));
            imported.push(offset);
            return reply({
                items: [tracks[offset]], next_offset: offset ? null : 1, skipped: offset,
            });
        }
        if (pathname.endsWith("/publish")) {
            posts.push(request.postDataJSON());
            return reply({ confirmed_tracks: 2, url: "https://open.spotify.com/", issue: null });
        }
        return route.abort();
    });

    await page.goto("/playlist-studio");
    const button = (name) => page.getByRole("button", { name, exact: true });
    await button("Spotify").click();
    await page.getByLabel("Search Spotify").fill("June");
    await expect(button("Start draft")).toHaveCount(2);
    await page.getByLabel("Spotify source").selectOption("playlists");
    await button("Import").click();
    await expect(page.getByText("Tracks imported · 2. Unavailable items skipped · 1.")).toBeVisible();
    expect(imported).toEqual([0, 1]);
    await button("Move Half Light up").click();
    await button("Publish to Spotify").click();
    const review = page.getByRole("dialog");
    await expect(review.getByRole("listitem")).toHaveText(["Half Light", "Night Ferry"]);
    await button("Cancel").click();
    await expect(review).not.toBeVisible();
    expect(posts).toEqual([]);
    await button("Publish to Spotify").click();
    await button("Create private playlist").click();
    await expect(review).toContainText("Spotify confirmed 2 of 2 tracks.");
    expect(posts).toEqual([{
        name: "Sea change", uris: [tracks[1].uri, tracks[0].uri], confirmed: true,
    }]);
    const saved = await page.evaluate(() => localStorage.getItem("resonance.studio.v1"));
    expect(saved).not.toContain("spotify:track:");
    expect(saved).not.toContain("Sea change");
});
