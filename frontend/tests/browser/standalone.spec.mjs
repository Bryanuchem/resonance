import { expect, test } from "@playwright/test";

function tone(frequency, name) {
    const rate = 16000;
    const length = 2 * rate;
    const samples = Buffer.alloc(length * 2 + 44);
    samples.write("RIFF");
    samples.writeUInt32LE(samples.length - 8, 4);
    samples.write("WAVEfmt ", 8);
    samples.writeUInt32LE(16, 16);
    samples.writeUInt16LE(1, 20);
    samples.writeUInt16LE(1, 22);
    samples.writeUInt32LE(rate, 24);
    samples.writeUInt32LE(rate * 2, 28);
    samples.writeUInt16LE(2, 32);
    samples.writeUInt16LE(16, 34);
    samples.write("data", 36);
    samples.writeUInt32LE(length * 2, 40);
    for (let i = 0; i < length; i++) {
        const value = 1800 * Math.sin(2 * Math.PI * frequency * i / rate);
        samples.writeInt16LE(Math.round(value), 44 + i * 2);
    }
    return { name, mimeType: "audio/wav", buffer: samples };
}

test("an invalid recording never starts the clock or takes a player's turn", async ({ page }) => {
    await page.goto("/standalone.html");
    const button = (name) => page.getByRole("button", { name, exact: true });
    await button("One Second Challenge").click();
    await page.getByLabel("Local audio files").setInputFiles([
        tone(0, "Aster - Silence.wav"),
        tone(0, "Blue - Quiet.wav"),
    ]);
    await page.getByLabel("Player 1 name").fill("Indigo");
    await page.getByLabel("Rounds", { exact: true }).selectOption("1");
    await button("Start game").click();
    await button("Play 1s clip").click();
    await expect(page.getByRole("alert")).toContainText("timer has not started");
    await expect(page.getByRole("progressbar")).toHaveCount(0);
    await button("Replace unavailable clip").click();
    await expect(button("Play 1s clip")).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
});

test("standalone game plays local clips and retains the result without an API", async ({ page }) => {
    const api = [];
    await page.route("**/api/**", (route) => {
        api.push(route.request().url());
        return route.abort();
    });

    await page.goto("/standalone.html");
    const button = (name) => page.getByRole("button", { name, exact: true });
    await button("One Second Challenge").click();
    await page.getByLabel("Local audio files").setInputFiles([
        tone(220, "Aster - Low.wav"),
        tone(440, "Blue - High.wav"),
    ]);
    await expect(page.getByText("2 of 2 selected")).toBeVisible();
    await button("Versus").click();
    await page.getByLabel("Player 1 name").fill("Indigo");
    await page.getByLabel("Player 2 name").fill("Violet");
    await page.getByLabel("Rounds", { exact: true }).selectOption("1");
    await button("Start game").click();
    await button("Play 1s clip").click();
    await expect(page.getByRole("progressbar")).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await page.keyboard.press("a");
    await page.keyboard.press("l");
    await expect(page.getByText("Indigo to answer")).toBeVisible();
    await button("Pass").click();
    await page.keyboard.press("l");
    await button("Pass").click();
    await button("Mark correct").last().click();
    await button("Finish game").click();
    await expect(page.getByRole("heading", { name: "Violet wins!" })).toBeVisible();
    await page.reload();
    await button("Leaderboard").click();
    await page.getByLabel("Match settings").selectOption({ index: 1 });
    await expect(page.getByText(/Violet · 1 win · 100 pts/)).toBeVisible();
    expect(api).toEqual([]);
    const stored = await page.evaluate(() => JSON.stringify(localStorage));
    expect(stored).not.toContain("Low.wav");
    expect(stored).not.toContain("High.wav");
});
