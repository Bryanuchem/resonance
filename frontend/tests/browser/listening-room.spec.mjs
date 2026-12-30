import { expect, test } from "@playwright/test";

import { installPlaybackFixture } from "./fixture.mjs";

test("music drawer selects music, queues it, and follows the active device", async ({ page }) => {
    await installPlaybackFixture(page);
    await page.goto("/?spotify=connected");
    await page.getByRole("button", { name: "Music, queue & devices" }).click();
    await page.getByRole("searchbox", { name: "Search Spotify" }).fill("Night Ferry");
    const result = page.getByRole("listitem").filter({ hasText: "Night Ferry" });
    await result.getByRole("button", { name: "Queue", exact: true }).click();
    await page.getByRole("group", { name: "Browse Spotify" }).getByRole("button", { name: "Queue", exact: true }).click();
    await expect(page.getByRole("listitem").filter({ hasText: "Night Ferry" })).toBeVisible();
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await result.getByRole("button", { name: "Play", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Night Ferry" })).toBeVisible();

    await page.getByRole("button", { name: "Devices", exact: true }).click();
    const device = page.getByRole("listitem").filter({ hasText: "Pocket speaker" });
    await device.getByRole("button", { name: "Use device" }).click();
    await expect(device).toContainText("Active");
});

test("shuffle, repeat and save follow confirmed playback", async ({ page }) => {
    await installPlaybackFixture(page);
    await page.goto("/?spotify=connected");
    await expect(page.getByRole("group", { name: "Spotify playback controls" })).toBeVisible();
    const shuffle = page.getByRole("button", { name: "Shuffle", exact: true });
    await shuffle.click();
    await expect(shuffle).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Repeat: Off" }).click();
    await page.getByRole("button", { name: "Repeat: All" }).click();
    await expect(page.getByRole("button", { name: "Repeat: One" })).toBeVisible();
    await page.getByRole("button", { name: "Save to Liked tracks" }).click();
    await page.getByRole("button", { name: "Remove from Liked tracks" }).click();
    await expect(page.getByRole("button", { name: "Save to Liked tracks" })).toBeVisible();
});

test("liked tracks can be removed and restored from the drawer", async ({ page }) => {
    await installPlaybackFixture(page);
    await page.goto("/?spotify=connected");
    const room = page.getByRole("region", { name: "Now playing" });
    const song = room.getByRole("link", { name: "After the Rain", exact: true });
    await expect(song).toHaveAttribute("href", "https://open.spotify.com/track/Example1");
    await expect(song).toHaveCSS("text-decoration-line", "none");
    await expect(room.getByRole("link", { name: "The Lantern Hours", exact: true }))
        .toHaveAttribute("href", "https://open.spotify.com/artist/ExampleArtist");
    await expect(room.getByRole("link", { name: "Blue Windows", exact: true }))
        .toHaveAttribute("href", "https://open.spotify.com/album/ExampleAlbum");
    await expect(room.getByText("Playing", { exact: false })).toHaveCount(0);
    await page.getByRole("button", { name: "Music, queue & devices" }).click();
    await page.getByRole("button", { name: "Liked tracks", exact: true }).click();
    const item = page.getByRole("listitem").filter({ hasText: "Night Ferry" });
    await item.getByRole("button", { name: "Play", exact: true }).click();
    await expect(room.getByRole("button", { name: "Remove from Liked tracks", exact: true })).toBeVisible();
    await item.getByRole("button", { name: "Remove Night Ferry from Liked tracks" }).click();
    await expect(item).toHaveCount(0);
    await expect(room.getByRole("button", { name: "Save to Liked tracks", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(item).toBeVisible();
    await expect(room.getByRole("button", { name: "Remove from Liked tracks", exact: true })).toBeVisible();
});

test("demo views fit desktop, tablet and phone and fullscreen remains accessible", async ({ page }) => {
    await installPlaybackFixture(page, false);
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "After the Rain" })).toBeVisible();
    for (const width of [1440, 768, 390]) {
        await page.setViewportSize({ width, height: 900 });
        for (const view of ["Cinema", "Vinyl", "Minimal", "Ambient", "Desktop"]) {
            await page.getByRole("button", { name: view, exact: true }).click();
            await expect(page.getByRole("slider", { name: "Playback position" })).toBeVisible();
            const overflow = await page.evaluate(() =>
                document.documentElement.scrollWidth > document.documentElement.clientWidth,
            );
            expect(overflow, `${view} at ${width}px`).toBe(false);
        }
    }

    await page.getByRole("button", { name: "Fullscreen cover" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("The Lantern Hours - After the Rain");
    await page.mouse.move(195, 10);
    await dialog.getByRole("button", { name: "Close fullscreen cover" }).click();
    await expect(dialog).toBeHidden();
});

test("DJ hides queue actions and rewind distinguishes one press from two", async ({ page }) => {
    const state = await installPlaybackFixture(page);
    await page.goto("/?spotify=connected");
    await page.getByRole("button", { name: "Music, queue & devices" }).click();
    await page.getByRole("checkbox", { name: "Spotify DJ session" }).check();
    await expect(page.getByRole("button", { name: "Queue", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Hide music drawer" }).click();

    const previous = page.getByRole("button", { name: "Previous", exact: true });
    await previous.click();
    await expect.poll(() => state.progress_ms).toBe(0);
    await expect(page.getByRole("heading", { name: "After the Rain" })).toBeVisible();
    await previous.dblclick();
    await expect(page.getByRole("heading", { name: "Night Ferry" })).toBeVisible();
});

test("the position freezes on pause and advances again after play", async ({ page }) => {
    await installPlaybackFixture(page);
    await page.goto("/?spotify=connected");
    const controls = page.getByRole("group", { name: "Spotify playback controls" });
    await controls.getByRole("button", { name: "Pause", exact: true }).click();
    const play = page.getByRole("button", { name: "Play", exact: true });
    await expect(play).toBeEnabled();
    const slider = page.getByRole("slider", { name: "Playback position" });
    const pausedAt = Number(await slider.inputValue());
    await play.click();
    await expect.poll(async () => Number(await slider.inputValue())).toBeGreaterThan(pausedAt);
});

test("demo transport works in fullscreen without sending any Spotify commands", async ({ page }) => {
    const commands = [];
    page.on("request", (request) => {
        if (request.method() === "POST") commands.push(request.url());
    });
    await installPlaybackFixture(page, false);
    await page.goto("/");
    const position = page.getByRole("slider", { name: "Playback position" });
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    const paused = Number(await position.inputValue());
    await page.keyboard.press("k");
    await expect.poll(async () => Number(await position.inputValue())).toBeGreaterThan(paused);
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Night Ferry" })).toBeVisible();
    await expect(position).toHaveAttribute("max", "188");
    expect(Number(await position.inputValue())).toBeLessThan(5);

    await page.keyboard.press("f");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Morrowfield - Night Ferry");
    await page.keyboard.press("l");
    await expect(dialog).toContainText("June Static - Open Window");
    await page.keyboard.press("m");
    await expect(dialog.getByRole("slider", { name: "Volume" })).toHaveValue("0");
    await page.keyboard.press("f");
    await expect(dialog).toBeHidden();
    await page.getByRole("button", { name: "Music, queue & devices" }).click();
    const first = page.getByRole("listitem").filter({ hasText: "After the Rain" });
    await first.getByRole("button", { name: "Select" }).click();
    await expect(page.getByRole("heading", { name: "After the Rain" })).toBeVisible();
    expect(commands).toEqual([]);
});

test("fullscreen waits for native exit before releasing the modal", async ({ page }) => {
    await page.addInitScript(() => {
        const exitFullscreen = document.exitFullscreen.bind(document);
        document.exitFullscreen = async () => {
            document.documentElement.dataset.exitRequested = "true";
            await new Promise((resolve) => {
                window.releaseFullscreenExit = resolve;
            });
            return exitFullscreen();
        };
    });
    await installPlaybackFixture(page, false);
    await page.goto("/");
    const trigger = page.getByRole("button", { name: "Fullscreen cover" });
    const dialog = page.getByRole("dialog");
    await trigger.click();
    await expect(dialog).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.fullscreenElement?.className))
        .toBe("cover-stage");
    await page.keyboard.press("f");
    await expect(page.locator("html")).toHaveAttribute("data-exit-requested", "true");
    // A slow native transition must not hide the modal ahead of the browser.
    await expect(dialog).toBeVisible();
    await page.evaluate(() => window.releaseFullscreenExit());
    await expect(dialog).toBeHidden();
    await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);
    await expect(trigger).toBeFocused();
    await page.getByRole("button", { name: "Music, queue & devices" }).click();
    await expect(page.getByRole("button", { name: "Hide music drawer" })).toBeVisible();
});

test("fullscreen fallback remains dismissible when native fullscreen is denied", async ({ page }) => {
    await page.addInitScript(() => {
        Element.prototype.requestFullscreen = () => Promise.reject(new Error("Denied"));
    });
    await installPlaybackFixture(page, false);
    await page.goto("/");
    const trigger = page.getByRole("button", { name: "Fullscreen cover" });
    await trigger.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    await page.getByRole("button", { name: "Music, queue & devices" }).click();
    await expect(page.getByRole("button", { name: "Hide music drawer" })).toBeVisible();
});

test("a late Spotify response cannot reset a demo or leave an old error", async ({ page }) => {
    await installPlaybackFixture(page);
    let complete;
    const pending = new Promise((resolve) => { complete = resolve; });
    await page.route("**/playback/pause", async (route) => {
        await pending;
        await route.fulfill({ status: 503, json: { detail: "Playback request interrupted." } });
    });
    await page.goto("/?spotify=connected");
    const request = page.waitForRequest("**/playback/pause");
    const controls = page.getByRole("group", { name: "Spotify playback controls" });
    await controls.getByRole("button", { name: "Pause", exact: true }).click();
    await request;
    await page.getByRole("button", { name: "Demo", exact: true }).click();
    const demo = page.getByRole("group", { name: "Demo playback controls" });
    await demo.getByRole("button", { name: "Next" }).click();
    const response = page.waitForResponse("**/playback/pause");
    complete();
    await response;
    await demo.getByRole("button", { name: "Pause" }).click();
    await expect(page.getByRole("heading", { name: "Night Ferry" })).toBeVisible();
    await page.getByRole("button", { name: "Spotify", exact: true }).click();
    await expect(page.getByRole("heading", { name: "After the Rain" })).toBeVisible();
    await expect(page.getByText("Playback request interrupted.")).toHaveCount(0);
});
