import { expect, test } from "@playwright/test";
import { installPlaybackFixture } from "./fixture.mjs";

test("Resonance exposes install metadata and keeps private API responses outside Cache Storage", async ({ page }) => {
    await installPlaybackFixture(page, false);
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "After the Rain" })).toBeVisible();
    const manifest = await page.request.get("/resonance.webmanifest");
    expect(manifest.ok()).toBeTruthy();
    expect((await manifest.json()).display).toBe("standalone");
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/resonance.webmanifest");
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL ?? "")).toContain("/resonance-sw.js");
    await page.reload();
    await expect(page.getByRole("heading", { name: "After the Rain" })).toBeVisible();
    expect(await page.evaluate(() => caches.keys())).toEqual([]);
    await page.goto("/standalone.html");
    await expect(page.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveAttribute("href", "/icons/resonance-orbit.svg");
    await expect(page.locator('link[rel="manifest"]')).toHaveCount(0);
});
