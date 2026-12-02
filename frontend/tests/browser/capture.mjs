import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { setTimeout } from "node:timers/promises";

import { chromium } from "@playwright/test";

import { installPlaybackFixture } from "./fixture.mjs";

const output = resolve(process.argv[2] ?? "../docs/devlog/listening-room");
const url = process.argv[3] ?? "http://127.0.0.1:5173/";
await mkdir(output, { recursive: true });

const browser = await chromium.launch();
try {
    const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        recordVideo: { dir: output, size: { width: 1440, height: 900 } },
    });
    const page = await context.newPage();
    const video = page.video();
    await installPlaybackFixture(page, false);
    await page.goto(url);
    await page.getByRole("heading", { name: "After the Rain" }).waitFor();
    await page.screenshot({ path: resolve(output, "cinema.png") });
    await setTimeout(6000);

    await page.getByRole("button", { name: "Music, queue & devices" }).click();
    const demoTrack = page.getByRole("listitem").filter({ hasText: "Night Ferry" });
    await demoTrack.getByRole("button", { name: "Select" }).click();
    await setTimeout(6000);
    await page.getByRole("button", { name: "Hide music drawer" }).click();

    for (const view of ["Vinyl", "Minimal", "Ambient", "Desktop"]) {
        await page.getByRole("button", { name: view, exact: true }).click();
        await page.screenshot({ path: resolve(output, view.toLowerCase() + ".png") });
        await setTimeout(6800);
    }

    await page.getByRole("button", { name: "Fullscreen cover" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.waitFor();
    await page.mouse.move(20, 350);
    await setTimeout(2900);
    await page.screenshot({ path: resolve(output, "fullscreen.png") });
    await setTimeout(5000);
    await page.mouse.move(80, 500, { steps: 20 });
    await setTimeout(1200);
    await dialog.getByRole("slider", { name: "Playback position" }).press("ArrowRight");
    await setTimeout(4300);
    await page.keyboard.press("Escape");
    if (await dialog.isVisible()) {
        await dialog.getByRole("button", { name: "Close fullscreen cover" }).focus();
        await page.keyboard.press("Enter");
    }
    await setTimeout(4300);
    await context.close();
    await video.saveAs(resolve(output, "capture.webm"));
    await video.delete();
} finally {
    await browser.close();
}
