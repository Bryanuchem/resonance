import { splitSides } from "./players.ts";
import type { Player, Settings, Side } from "./players";
import type { Question } from "./types";

export interface Attempt {
    playerId: string;
    sideId: string;
    choice: string;
    elapsed: number;
    correct: boolean;
    hinted: boolean;
    points: number;
}

export interface Round {
    question: Question;
    attempts: Attempt[];
}

export interface Match {
    id: string;
    settings: Settings;
    sides: Side[];
    deck: Question[];
    index: number;
    previous: Round[];
    attempts: Attempt[];
    phase: "ready" | "live" | "pass" | "reveal" | "final";
    active?: Player;
    hinted: boolean;
    started: number;
    sprintStart?: number;
    bid?: { player: Player; seconds: number };
}

export type Action =
    | { type: "start"; now: number }
    | { type: "bid"; player: Player; seconds: number }
    | { type: "buzz"; player: Player; now: number }
    | { type: "hint" }
    | { type: "answer"; choice: string; now: number; verdict?: boolean }
    | { type: "timeout"; now: number }
    | { type: "correct"; index: number }
    | { type: "skip" }
    | { type: "next" };

export function createMatch(settings: Settings, players: Player[], deck: Question[]): Match {
    if (!deck.length || deck.length < settings.rounds) throw new Error("Choose fewer rounds.");
    return {
        id: crypto.randomUUID(),
        settings,
        sides: splitSides(players, settings.mode),
        deck,
        index: 0,
        previous: [],
        attempts: [],
        phase: "ready",
        hinted: false,
        started: 0,
    };
}

export function score(attempt: Omit<Attempt, "points">, settings: Settings) {
    if (!attempt.correct) return 0;
    const remaining = 1 - attempt.elapsed / (settings.seconds * 1000);
    const bonus = settings.speed ? Math.round(10 * Math.max(0, remaining)) : 0;
    return (attempt.hinted ? 50 : 100) + bonus;
}

export function survivors(match: Match, current = true) {
    let sides = match.sides;
    if (match.settings.format !== "Last Player Standing") return sides;
    const rounds = match.previous.map((round) => round.attempts);
    if (current) rounds.push(match.attempts);
    for (const attempts of rounds) {
        const safe = sides.filter((side) => attempts.some((item) => item.correct && item.sideId === side.id));
        if (safe.length) sides = safe;
    }
    return sides;
}

export function timeLeft(match: Match, now: number) {
    return Math.max(0, match.settings.seconds * 1000 - (now - (match.sprintStart ?? match.started)));
}

export function standings(match: Match, current = true) {
    const attempts = match.previous.flatMap((round) => round.attempts);
    if (current) attempts.push(...match.attempts);
    const eligible = survivors(match, current);
    return match.sides.map((side) => {
        const answers = attempts.filter((answer) => answer.sideId === side.id);
        return {
            ...side,
            out: !eligible.includes(side),
            points: answers.reduce((sum, answer) => sum + answer.points, 0),
            correct: answers.filter((answer) => answer.correct).length,
        };
    }).sort((a, b) => Number(a.out) - Number(b.out) || b.points - a.points);
}

export function leaders(match: Match, current = true) {
    const sorted = standings(match, current);
    return sorted.filter((side) => !side.out && side.points === sorted[0].points);
}

export function available(match: Match) {
    const eligible = match.index >= match.settings.rounds ? leaders(match, false) : survivors(match, false);
    return eligible.filter((side) => !match.attempts.some((attempt) => attempt.sideId === side.id));
}

export function isAuction(match: Match) {
    return match.deck[match.index].game === "Music Auction" && match.settings.mode !== "Solo";
}

export function isPassing(match: Match) {
    return match.settings.method === "Pass & play" && !isAuction(match);
}

export function turn(match: Match) {
    const sides = available(match);
    if (!sides.length) return;
    const index = isPassing(match) ? 0 : match.index % sides.length;
    const side = sides[index];
    const rotation = isPassing(match) ? match.index : Math.floor(match.index / sides.length);
    return side.players[rotation % side.players.length];
}

export function clipLength(match: Match) {
    if (match.deck[match.index].game === "One Second Challenge") return 1;
    return match.bid?.seconds ?? match.settings.clip;
}

function finishAttempt(match: Match, now: number, choice: string, verdict?: boolean): Match {
    const { active, settings, hinted, started } = match;
    if (!active) return { ...match, phase: "reveal" };
    const side = match.sides.find((candidate) => candidate.players.includes(active))!;
    const correct = verdict ?? choice === match.deck[match.index].answer;
    const attempt = {
        playerId: active.id,
        sideId: side.id,
        choice,
        elapsed: Math.max(0, now - started),
        correct,
        hinted,
    };
    const attempts = [...match.attempts, { ...attempt, points: score(attempt, settings) }];
    const updated = { ...match, attempts, active: undefined, started: now };
    if (settings.format === "Hot Seat") {
        if (timeLeft(match, now) === 0 || match.index + 1 >= match.deck.length) {
            return { ...updated, phase: "final" };
        }
        return {
            ...updated,
            active,
            previous: [...match.previous, { question: match.deck[match.index], attempts }],
            index: match.index + 1,
            attempts: [],
            hinted: false,
        };
    }
    if (!available(updated).length || isAuction(match)) return { ...updated, phase: "reveal" };
    if (isPassing(match)) return { ...updated, phase: "pass", hinted: false };
    if (!correct && settings.steals) {
        const next = settings.method === "Turns" ? turn(updated) : undefined;
        return { ...updated, active: next };
    }
    return { ...updated, phase: "reveal" };
}

export function hasNext(match: Match) {
    if (match.settings.format === "Last Player Standing" && survivors(match).length === 1) return false;
    if (match.index + 1 < match.settings.rounds) return true;
    return match.index + 1 < match.deck.length && leaders(match).length > 1
        && match.index < match.settings.rounds + 2;
}

export function advance(match: Match, action: Action): Match {
    if (match.phase === "final") return match;
    if (match.phase === "reveal") {
        if (action.type === "correct" && match.attempts[action.index]) {
            const attempts = match.attempts.map((answer, index) => {
                const correct = index === action.index ? !answer.correct : isPassing(match) && answer.correct;
                return { ...answer, correct, points: score({ ...answer, correct }, match.settings) };
            });
            return { ...match, attempts };
        }
        if (action.type !== "next") return match;
        if (!hasNext(match)) return { ...match, phase: "final" };
        return {
            ...match,
            previous: [
                ...match.previous,
                { question: match.deck[match.index], attempts: match.attempts },
            ],
            phase: "ready",
            index: match.index + 1,
            attempts: [],
            hinted: false,
            active: undefined,
            bid: undefined,
        };
    }

    if (match.phase === "ready" || match.phase === "pass") {
        if (action.type === "bid" && isAuction(match)) {
            if (!available(match).some((side) => side.players.includes(action.player))) return match;
            if (action.seconds >= (match.bid?.seconds ?? 16) || action.seconds < 1) return match;
            return { ...match, bid: { player: action.player, seconds: action.seconds } };
        }
        if (action.type !== "start" || (isAuction(match) && !match.bid)) return match;
        const assign = match.settings.mode === "Solo" || match.settings.method === "Turns" || isPassing(match);
        const active = match.bid?.player ?? (assign ? turn(match) : undefined);
        const sprintStart = match.settings.format === "Hot Seat" ? action.now : undefined;
        return { ...match, phase: "live", started: action.now, sprintStart, active };
    }

    if (action.type === "skip") return { ...match, phase: "reveal" };
    if (action.type === "hint") return { ...match, hinted: true };
    if (!("now" in action)) return match;
    if (timeLeft(match, action.now) === 0) {
        return finishAttempt(match, action.now, "Time up", false);
    }
    if (action.type === "buzz" && !match.active) {
        const allowed = available(match).some((side) => side.players.includes(action.player));
        if (allowed) return { ...match, active: action.player };
    }
    if (action.type === "answer" && match.active) {
        return finishAttempt(match, action.now, action.choice, action.verdict);
    }
    return match;
}
