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
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    const play = page.getByRole("button", { name: "Play", exact: true });
    await expect(play).toBeEnabled();
    const slider = page.getByRole("slider", { name: "Playback position" });
    const pausedAt = Number(await slider.inputValue());
    await play.click();
    await expect.poll(async () => Number(await slider.inputValue())).toBeGreaterThan(pausedAt);
});
