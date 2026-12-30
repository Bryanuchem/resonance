import test from "node:test";
import assert from "node:assert/strict";

import { advance, clipLength, createMatch, standings, turn } from "../src/arcade/match.ts";
import { newPlayer, resolvePlayers } from "../src/arcade/players.ts";
import { leaderboard, profiles, summarize } from "../src/arcade/scores.ts";

const rules = {
    game: "Music IQ", format: "Classic", mode: "Versus", method: "Buzzers", rounds: 1, seed: 11,
    seconds: 20, difficulty: "Medium", clip: 5, speed: false, steals: true,
};
const players = ["Mina", "Jae", "Sage", "Luka"].map((name, i) => ({
    ...newPlayer(i), id: String(i), name,
}));
const questions = Array.from({ length: 6 }, (_, i) => ({
    id: String(i), answer: "Correct", category: "Theory", game: "Music IQ",
}));

const ready = (settings = {}) => createMatch({ ...rules, ...settings }, players.slice(0, 2), questions);
const start = (match) => advance(match, { type: "start", now: 1000 });
const buzz = (match, index) => advance(match, { type: "buzz", player: players[index], now: 1100 });
const answer = (match, choice = "Correct") => advance(match, { type: "answer", choice, now: 2000 });
const next = (match) => advance(match, { type: "next" });

test("new profiles cannot inherit existing names or duplicate another buzzer", () => {
    const rows = [{ ...newPlayer(0), name: "  mina " }];
    assert.throws(() => resolvePlayers(rows, [players[0]], rules), /saved players/);
    assert.equal(resolvePlayers([players[0]], [players[0]], rules)[0].id, "0");
    assert.throws(() => resolvePlayers([...rows, players[0]], [], rules), /different name/);
    assert.throws(() => resolvePlayers([players[0], { ...players[1], key: "a" }], [], rules), /buzzer/);
});

test("first buzzer locks, steals exclude the original player and hint reduces score", () => {
    const first = buzz(start(ready()), 0);
    assert.equal(buzz(first, 1), first);
    const wrong = answer(first, "Wrong");
    assert.equal(wrong.phase, "live");
    assert.equal(buzz(wrong, 0), wrong);
    const stolen = answer(advance(buzz(wrong, 1), { type: "hint" }));
    assert.equal(stolen.phase, "reveal");
    assert.equal(standings(stolen)[0].points, 50);
    assert.equal(standings(stolen)[0].name, "Jae");
    const corrected = advance(stolen, { type: "correct", index: 0 });
    assert.equal(standings(corrected)[0].name, "Mina");
    assert.equal(standings(corrected)[1].points, 0);
    assert.equal(next(corrected).phase, "final");
});

test("timeouts and repeated skips cannot produce endless tie-breaks", () => {
    const live = buzz(start(ready({ steals: false })), 0);
    const late = advance(live, { type: "answer", choice: "Correct", now: 21000 });
    assert.equal(late.attempts[0].points, 0);
    let replay = next(late);
    assert.equal(replay.phase, "ready");
    for (let i = 0; i < 3; i++) replay = next(advance(start(replay), { type: "skip" }));
    assert.equal(replay.phase, "final");
    assert.ok(summarize(replay).results.every((result) => !result.win));
    assert.equal(next(replay), replay);
});

test("team turns rotate speakers and only tied leaders reach sudden death", () => {
    const match = createMatch({ ...rules, mode: "Teams", method: "Turns", rounds: 3 }, players, questions);
    const second = next(answer(start(match)));
    assert.equal(turn(second).name, "Jae");
    const third = next(answer(start(second)));
    assert.equal(turn(third).name, "Sage");
    const final = next(answer(start(third)));
    assert.deepEqual(summarize(final).results.map((result) => result.win), [true, true, false, false]);

    const contest = createMatch({ ...rules, rounds: 2 }, players, questions);
    const tie = next(answer(buzz(start(next(answer(buzz(start(contest), 0)))), 1)));
    assert.equal(tie.index, 2);
    assert.equal(buzz(start(tie), 2).active, undefined);
    assert.equal(buzz(start(tie), 1).active.name, "Jae");
});

test("pass and play conceals individual responses until everyone answers", () => {
    const first = answer(start(ready({ method: "Pass & play" })));
    assert.equal(first.phase, "pass");
    assert.equal(standings(first, false)[0].points, 0);
    assert.equal(start(first).active.name, "Jae");
    const second = answer(start(first));
    assert.equal(second.phase, "reveal");
    assert.deepEqual(standings(second).map((row) => row.points), [100, 100]);
});

test("host correction and leaderboard use immutable outcomes, speed and matching rules", () => {
    const live = buzz(start(ready({ method: "Host", speed: true })), 1);
    const end = next(advance(live, { type: "answer", choice: "Spoken answer", verdict: true, now: 3000 }));
    const session = summarize(end);
    assert.equal(session.results[0].points, 109);
    assert.equal(session.results[0].fastest, 2000);
    assert.equal(leaderboard([session], rules).length, 0);
    assert.equal(profiles([session]).length, 2);
    const [leader] = leaderboard([session, session], session.settings);
    assert.equal(leader.bestStreak, 2);
    assert.equal(leader.opponents.get("0").wins, 2);
});

test("co-op pools points and auction bids must decrease before the round", () => {
    const cooperative = next(answer(buzz(start(ready({ mode: "Co-op" })), 0)));
    assert.ok(summarize(cooperative).results.every((result) => result.win));
    const auction = createMatch(rules, players, [{ ...questions[0], game: "Music Auction" }]);
    assert.equal(start(auction).phase, "ready");
    const bid = advance(auction, { type: "bid", seconds: 5, player: players[0] });
    assert.equal(advance(bid, { type: "bid", seconds: 10, player: players[1] }), bid);
    const locked = start(advance(bid, { type: "bid", seconds: 2, player: players[1] }));
    assert.equal(clipLength(locked), 2);
    assert.equal(locked.active.name, "Jae");
    assert.equal(answer(locked, "Wrong").phase, "reveal");
});

test("hot seat advances immediately and expires on one shared deadline", () => {
    const match = createMatch(
        { ...rules, mode: "Solo", format: "Hot Seat", seconds: 60, rounds: 6 },
        [players[0]],
        questions,
    );
    const live = answer(start(match));
    assert.equal(live.phase, "live");
    assert.equal(live.index, 1);
    const second = advance(live, { type: "answer", choice: "Correct", now: 60999 });
    const end = advance(second, { type: "answer", choice: "Correct", now: 61000 });
    assert.equal(end.phase, "final");
    assert.equal(standings(end)[0].points, 200);
    assert.equal(end.attempts[0].choice, "Time up");
});

test("last player standing reinstates all after a shared miss and awards the survivor", () => {
    const match = ready({ format: "Last Player Standing", method: "Pass & play", rounds: 5 });
    const draw = answer(start(answer(start(match), "Miss")), "Miss");
    const second = next(draw);
    assert.equal(second.phase, "ready");
    assert.ok(standings(second).every((side) => !side.out));
    const reveal = answer(start(answer(start(second), "Miss")));
    const final = next(reveal);
    assert.equal(final.phase, "final");
    assert.equal(standings(final)[1].out, true);
    assert.equal(summarize(final).results.find((item) => item.win).name, "Jae");
});

test("leaderboard never combines different data or audio pools", () => {
    const first = {...rules, poolKey:"scope-a", mode:"Solo", method:"Turns", steals:false};
    const next = {...first,poolKey:"scope-b"};
    const session = summarize(createMatch(first,[players[0]],questions));
    assert.equal(leaderboard([session],next).length,0);
    assert.equal(leaderboard([session],first).length,1);
});
