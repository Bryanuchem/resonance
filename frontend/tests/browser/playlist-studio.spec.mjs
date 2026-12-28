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
    await page.getByRole("textbox", { name: "Version name" }).fill("First arrangement");
    await button("Save named version").click();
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
    await expect(page.getByRole("button", { name: /^Open draft / })).toHaveCount(2);
});

test("Spotify imports all pages, reports skipped items and only publishes after review", async ({ page }) => {
    const imported = [];
    const posts = [];
    const auditions = [];
    const pauses = [];
    const tracks = ["Night Ferry", "Half Light"].map((title, index) => ({
        kind: "track",
        title,
        subtitle: "June Static",
        playable: true,
        duration_ms: 200000 + index * 10000,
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
        if (pathname.endsWith("/playback/pause")) {
            pauses.push(request.method());
            return route.fulfill({ status: 204 });
        }
        if (pathname.endsWith("/music/play-sequence")) {
            auditions.push(request.postDataJSON());
            return route.fulfill({ status: 204 });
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
    await button("Audition Half Light").click();
    await expect(button("Play two tracks")).toBeEnabled();
    await button("Play two tracks").click();
    await expect(page.getByRole("complementary", { name: "Audition panel" }).getByRole("status")).toContainText("Requested ordered playback");
    expect(auditions).toEqual([{ uris: [tracks[1].uri, tracks[0].uri] }]);
    await button("Next draft track").click();
    await expect(page.getByRole("complementary", { name: "Audition panel" }).getByRole("status")).toHaveCount(0);
    await button("Pause Spotify").click();
    await expect(page.getByRole("complementary", { name: "Audition panel" }).getByRole("status")).toContainText("Requested pause");
    expect(pauses).toEqual(["POST"]);
    await button("Save version").click();
    await page.getByRole("textbox", { name: "Version name" }).fill("Temporary mix");
    await button("Save named version").click();
    await expect(button("Export JSON")).toHaveCount(0);
    await button("Duplicate draft").click();
    await expect(button("Rename Sea change (copy)")).toBeVisible();
    await expect(button("Export JSON")).toHaveCount(0);
    await button("Open draft Sea change").click();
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

test("studio library, candidate positioning, named comparison, multi-select and sections", async ({ page }) => {
    await page.goto("/playlist-studio");
    const button = (name) => page.getByRole("button", { name, exact: true });
    const sequence = page.getByRole("list", { name: "Track sequence" });
    const titles = () => sequence.locator(".studio-track-row .studio-credit strong").allTextContents();
    await expect(page.getByRole("region", { name: "Draft library" })).toBeVisible();
    await expect(sequence).toContainText("Opening");
    await expect(sequence).toContainText("Midnight");
    await expect(page.getByRole("button", { name: "Play two tracks" })).toHaveCount(0);
    await expect(page.getByRole("complementary", { name: "Audition panel" })).toContainText("Silent local draft");
    await button("Save version").click();
    await page.getByRole("textbox", { name: "Version name" }).fill("Original");
    await button("Save named version").click();
    await expect(page.getByRole("combobox", { name: "Compare with" })).toHaveValue("version-0");
    await button("Candidates").click();
    await page.getByRole("searchbox", { name: "Search candidates" }).fill("blue");
    await expect(button("Add Blue Windows")).toBeVisible();
    await expect(button("Add Red Horizon")).toHaveCount(0);
    await page.getByRole("combobox", { name: "Insert candidates at" }).selectOption({ label: "Before 2. Open Window" });
    await button("Add Blue Windows").click();
    expect((await titles()).slice(0, 3)).toEqual(["Night Ferry", "Blue Windows", "Open Window"]);
    await page.getByRole("checkbox", { name: "Select Blue Windows" }).check();
    await page.getByRole("checkbox", { name: "Select Open Window" }).check();
    await button("↓ Move selected").click();
    expect((await titles()).slice(0, 4)).toEqual(["Night Ferry", "After the Rain", "Blue Windows", "Open Window"]);
    await page.getByLabel("Section for selected tracks").fill("Closing");
    await button("Move to section").click();
    expect((await titles()).slice(-2)).toEqual(["Blue Windows", "Open Window"]);
    await expect(sequence).toContainText("Closing");
    await button("Clear").click();
    await button("Compare").click();
    await expect(page.getByLabel("Comparison totals")).toContainText("1 added");
    await page.getByRole("checkbox", { name: "Show changes only" }).check();
    await expect(page.getByRole("list", { name: "Reference sequence" })).toContainText("Blue Windows");
    await button("Restore version").click();
    expect(await titles()).toEqual(["Night Ferry", "Open Window", "After the Rain", "Salt Lines", "Half Light"]);
    await button("Undo").click();
    await expect(sequence).toContainText("Closing");
    await button("Duplicate draft").click();
    await expect(button("Open draft After hours (copy)")).toBeVisible();
    await page.reload();
    await expect(button("Open draft After hours (copy)")).toHaveAttribute("aria-pressed", "true");
    await button("Audition Blue Windows").click();
    await expect(page.getByRole("complementary", { name: "Audition panel" })).toContainText("Blue Windows");
    await button("Next draft track").click();
    await expect(page.getByRole("complementary", { name: "Audition panel" })).toContainText("Open Window");
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
});

test("candidate drag and track drag insert at the exact card position", async ({ page }) => {
    await page.goto("/playlist-studio");
    const sequence = page.getByRole("list", { name: "Track sequence" });
    const order = () => sequence.locator(".studio-track-row .studio-credit strong").allTextContents();
    const from = page.locator(".studio-candidates li").filter({ hasText: "Red Horizon" });
    const target = sequence.locator(".studio-track-row").filter({ hasText: "Open Window" });
    await from.dragTo(target, { targetPosition: { x: 20, y: 5 } });
    expect((await order()).slice(0, 3)).toEqual(["Night Ferry", "Red Horizon", "Open Window"]);
    const closing = sequence.locator(".studio-track-row").filter({ hasText: "Half Light" });
    const opener = sequence.locator(".studio-track-row").filter({ hasText: "Night Ferry" });
    await closing.dragTo(opener, { targetPosition: { x: 20, y: 5 } });
    expect((await order())[0]).toBe("Half Light");
});
