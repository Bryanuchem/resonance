import { leaders, standings } from "./match.ts";
import type { Match } from "./match";
import type { Settings, Profile } from "./players";

export interface Result extends Profile {
    sideId: string;
    win: boolean;
    points: number;
    correct: number;
    attempts: number;
    fastest: number | null;
    categories: string[];
}

export interface Session {
    id: string;
    date: string;
    rules: number;
    settings: Settings;
    results: Result[];
}

const storageKey = "resonance.arcade.sessions.v1";

export function readSessions(): Session[] {
    try {
        const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
        return Array.isArray(saved) ? saved.filter((entry) => entry?.rules === 1
            && entry.settings && Array.isArray(entry.results)) : [];
    } catch {
        return [];
    }
}

export function saveSessions(sessions: Session[]) {
    localStorage.setItem(storageKey, JSON.stringify(sessions));
}

export function profiles(sessions: Session[]): Profile[] {
    const players = new Map<string, Profile>();
    for (const result of sessions.flatMap((entry) => entry.results)) {
        players.set(result.id, { id: result.id, name: result.name });
    }
    return [...players.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function target(match: Match) {
    if (match.settings.format === "Hot Seat") return Math.min(match.deck.length, 6) * 100;
    return Math.ceil(match.settings.rounds * 0.6) * 100;
}

export function summarize(match: Match): Session {
    const scores = standings(match);
    const rounds = [...match.previous, { question: match.deck[match.index], attempts: match.attempts }];
    const results = scores.flatMap((side) => side.players.map((player) => {
        const answers = rounds.flatMap((round) => round.attempts
            .filter((attempt) => attempt.playerId === player.id)
            .map((attempt) => ({ ...attempt, category: round.question.category })));
        const correct = answers.filter((answer) => answer.correct);
        const win = scores.length === 1
            ? side.points >= target(match)
            : side.id === scores[0].id && leaders(match).length === 1;
        return {
            id: player.id,
            name: player.name,
            sideId: side.id,
            points: answers.reduce((sum, answer) => sum + answer.points, 0),
            win,
            correct: correct.length,
            attempts: answers.length,
            fastest: correct.length ? Math.round(Math.min(...correct.map((answer) => answer.elapsed))) : null,
            categories: correct.map((answer) => answer.category),
        };
    }));
    return { id: match.id, date: new Date().toISOString(), settings: match.settings, rules: 1, results };
}

function sameRules(first: Settings, second: Settings) {
    if (first.poolKey !== second.poolKey) return false;
    if (first.game !== second.game || first.mode !== second.mode || first.format !== second.format) {
        return false;
    }
    if (first.format === "Hot Seat") return true;
    const assigned = first.mode === "Solo" || first.game === "Music Auction";
    if (!assigned && first.method !== second.method) return false;
    const canSteal = !assigned && first.mode !== "Co-op" && first.method !== "Pass & play";
    if (canSteal && first.steals !== second.steals) return false;
    const usesClips = ["Name That Tune", "Who Sang It", "Party Mix"].includes(first.game)
        || (first.game === "Music Auction" && first.mode === "Solo");
    if (usesClips && first.clip !== second.clip) return false;
    return first.difficulty === second.difficulty && first.speed === second.speed
        && first.seconds === second.seconds && first.rounds === second.rounds;
}

export function leaderboard(sessions: Session[], settings: Settings) {
    const matches = sessions.filter((session) => sameRules(session.settings, settings));
    return profiles(matches).map((player) => {
        let streak = 0;
        let bestStreak = 0;
        let wins = 0;
        let points = 0;
        let correct = 0;
        let attempts = 0;
        let games = 0;
        let fastest = Infinity;
        const categories = new Map<string, number>();
        const opponents = new Map<string, { name: string; wins: number; losses: number }>();
        for (const session of matches) {
            const result = session.results.find((entry) => entry.id === player.id);
            if (!result) continue;
            games++;
            correct += result.correct;
            attempts += result.attempts;
            points += result.points;
            if (result.fastest !== null) fastest = Math.min(fastest, result.fastest);
            if (result.win) wins++;
            streak = result.win ? streak + 1 : 0;
            bestStreak = Math.max(streak, bestStreak);
            for (const category of result.categories) {
                categories.set(category, (categories.get(category) ?? 0) + 1);
            }
            for (const other of session.results) {
                if (other.sideId === result.sideId) continue;
                const record = opponents.get(other.id) ?? { name: other.name, wins: 0, losses: 0 };
                record.name = other.name;
                if (result.win) record.wins++;
                if (other.win) record.losses++;
                opponents.set(other.id, record);
            }
        }
        const best = [...categories.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
        const accuracy = attempts ? Math.round(100 * correct / attempts) + "%" : "—";
        return { ...player, games, points, wins, bestStreak, accuracy, best, opponents, fastest };
    }).sort((a, b) => b.wins - a.wins || b.points - a.points);
}
