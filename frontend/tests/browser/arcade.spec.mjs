import { expect, test } from "@playwright/test";

test("a local buzzer contest locks the first player and keeps the result", async ({ page }) => {
    await page.goto("/arcade");
    await expect(page.getByRole("navigation", { name: "Rooms" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Open standalone/ }))
        .toHaveAttribute("href", "/standalone.html");
    const button = (name) => page.getByRole("button", { name, exact: true });
    await button("Versus").click();
    await page.getByLabel("Player 1 name").fill("Mina");
    await page.getByLabel("Player 2 name").fill("Jae");
    await page.getByLabel("Rounds", { exact: true }).selectOption("1");
    await button("Start game").click();
    await button("Show question").click();
    await page.keyboard.press("a");
    await page.keyboard.press("l");
    await expect(page.getByText("Mina to answer")).toBeVisible();
    await button("Hint −50 pts").click();
    await button("Pass").click();
    await page.keyboard.press("l");
    await expect(page.getByText("Jae to answer")).toBeVisible();
    await button("Pass").click();
    await button("Mark correct").last().click();
    await button("Finish game").click();
    await expect(page.getByRole("heading", { name: "Jae wins!" })).toBeVisible();
    await page.reload();
    await button("Leaderboard").click();
    await page.getByLabel("Match settings").selectOption({ index: 1 });
    await expect(page.getByText(/Jae · 1 win · 50 pts/)).toBeVisible();
});

test("one-second audio rounds support a mobile solo session", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 820 });
    await page.goto("/arcade");
    const button = (name) => page.getByRole("button", { name, exact: true });
    await button("One Second Challenge").click();
    await page.getByLabel("Player 1 name").fill("Ava");
    await page.getByLabel("Rounds", { exact: true }).selectOption("1");
    await button("Start game").click();
    await button("Play 1s clip").click();
    await expect(page.getByText("Ava to answer")).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await page.keyboard.press("1");
    await button("Finish game").click();
    await expect(button("Play again")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("all seven games launch in the standalone room and show a playable round", async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto("/standalone.html");
    await expect(page.getByRole("navigation", { name: "Rooms" })).toHaveCount(0);
    const button = (name) => page.getByRole("button", { name, exact: true });
    await expect(page.getByText("Open standalone")).toHaveCount(0);
    await page.getByLabel("Player 1 name").fill("Ava");
    await page.getByLabel("Rounds", { exact: true }).selectOption("1");
    for (const game of [
        "Music IQ", "Chart Wars", "Name That Tune", "Who Sang It",
        "One Second Challenge", "Music Auction", "Party Mix",
    ]) {
        await button(game).click();
        await button("Start game").click();
        await page.getByRole("button", { name: /Show question|Play .* clip/ }).click();
        await expect(page.getByText("Ava to answer")).toBeVisible();
        await expect(page.getByRole("alert")).toHaveCount(0);
        await page.keyboard.press("1");
        await button("Finish game").click();
        await button("Play again").click();
    }
});

test("last player standing conceals choices then eliminates the loser", async ({ page }) => {
    await page.goto("/arcade");
    const button = (name) => page.getByRole("button", { name, exact: true });
    await button("Last Player Standing").click();
    await page.getByLabel("Player 1 name").fill("Mina");
    await page.getByLabel("Player 2 name").fill("Jae");
    await button("Start game").click();
    await button("Show question").click();
    await button("Pass").click();
    await expect(page.getByText("The answer", { exact: true })).toHaveCount(0);
    await button("Show question").click();
    await button("Pass").click();
    await button("Mark correct").first().click();
    await button("Finish game").click();
    await expect(page.getByRole("heading", { name: "Mina wins!" })).toBeVisible();
});

test("a team can win a verbal auction bid with the shortest clip", async ({ page }) => {
    await page.goto("/arcade");
    const button = (name) => page.getByRole("button", { name, exact: true });
    await button("Music Auction").click();
    await button("Teams").click();
    await page.getByLabel("Player 1 name").fill("Mina");
    await page.getByLabel("Player 2 name").fill("Jae");
    await page.getByLabel("Rounds", { exact: true }).selectOption("1");
    await button("Start game").click();
    await button("Mina bids 5s").click();
    await button("Jae bids 3s").click();
    await button("Play 3s clip").click();
    await expect(page.getByText("Jae to answer")).toBeVisible();
    await button("Pass").click();
    await button("Mark correct").click();
    await button("Finish game").click();
    await expect(page.getByRole("heading", { name: "Team Gold wins!" })).toBeVisible();
});

test("cooperative play pools points and supports host adjudication", async ({ page }) => {
    await page.goto("/arcade");
    const button = (name) => page.getByRole("button", { name, exact: true });
    await button("Co-op").click();
    await page.getByLabel("Answer style", { exact: true }).selectOption("Host");
    await page.getByLabel("Player 1 name").fill("Mina");
    await page.getByLabel("Player 2 name").fill("Jae");
    await page.getByLabel("Rounds", { exact: true }).selectOption("1");
    await button("Start game").click();
    await button("Show question").click();
    await button("Jae").click();
    await button("Correct").click();
    await button("Finish game").click();
    await expect(page.getByRole("heading", { name: "Target reached" })).toBeVisible();
});

test("Chart Wars uses a dated real source and supports imported snapshots", async ({page}) => {
    await page.goto("/arcade");
    const button=(name)=>page.getByRole("button",{name,exact:true});
    await button("Chart Wars").click();
    await expect(page.getByText(/ListenBrainz public community listens/)).toBeVisible();
    await page.getByLabel("Chart source").selectOption("Historical positions");
    await expect(page.getByText(/dated Billboard Hot 100 observations/)).toBeVisible();
    await page.getByLabel("Player 1 name").fill("Mina");
    await page.getByLabel("Rounds",{exact:true}).selectOption("1");
    await button("Start game").click();
    await button("Show question").click();
    await button("Pass").click();
    await expect(page.getByRole("link",{name:/Billboard Hot 100/})).toBeVisible();
    await button("Finish game").click();
    await button("Play again").click();
    await page.getByLabel("Chart source").selectOption("Imported snapshot");
    const pack={id:"verified-fixture",name:"Authorized fixture chart",metric:"plays",from:"2026-01-01",to:"2026-01-07",retrieved:"2026-01-08",sourceUrl:"https://example.com/data",rows:Array.from({length:5},(_,i)=>({id:String(i),title:"Track "+i,artist:"Artist "+i,value:1000*(i+1)}))};
    await page.getByLabel("Chart snapshot").setInputFiles({name:"fixture.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(pack))});
    await expect(page.getByText(/Authorized fixture chart · 5 observations/)).toBeVisible();
    await button("Start game").click();
    await button("Show question").click();
    await button("Pass").click();
    await expect(page.getByRole("link",{name:/Authorized fixture chart/})).toBeVisible();
});

test("Party Mix can be trivia-only and stays usable on mobile", async ({page})=>{
    await page.setViewportSize({width:390,height:844});
    await page.goto("/arcade");
    const button=(name)=>page.getByRole("button",{name,exact:true});
    await button("Party Mix").click();
    const mix=page.locator(".arc-pool-config").filter({hasText:"Mix your rounds"});
    await mix.getByRole("button",{name:"Name That Tune",exact:true}).click();
    await expect(page.getByRole("region",{name:"Clip library"})).toHaveCount(0);
    await page.getByLabel("Music collection").selectOption("Afrobeats & Afropop");
    await page.getByLabel("From year").fill("2010");
    await page.getByLabel("Through year").fill("2026");
    await page.getByLabel("Player 1 name").fill("Mina");
    await page.getByLabel("Rounds",{exact:true}).selectOption("1");
    await button("Start game").click();
    await expect(button("Show question")).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
