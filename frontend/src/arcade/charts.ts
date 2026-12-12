import { demoRecordings } from "./library.ts";
import { shuffled } from "./random.ts";
import type { Question } from "./types";

// Deliberately imaginary. No streaming service or listening history is involved.
const weekly = [
    [32, 41], [17, 23], [12, 8], [23, 29], [65, 52], [38, 34],
    [56, 48], [10, 13], [41, 62], [20, 17], [27, 31], [49, 56],
];

interface Observation {
    title: string;
    current: number;
    previous: number;
    week: string;
}

export function rankedSnapshot(rows: Observation[], week: string) {
    const seen = new Set<string>();
    return rows.filter(({ title, current, previous, week: observed }) => {
        if (!title || seen.has(title) || observed !== week) return false;
        if (![current, previous].every((value) => Number.isSafeInteger(value) && value >= 0)) {
            return false;
        }
        seen.add(title);
        return true;
    }).sort((left, right) => right.current - left.current);
}

export function chartQuestions(random: () => number): Question[] {
    const week = "2026-12-06";
    const chart = rankedSnapshot(demoRecordings.map(({ title }, index) => ({
        title, week,
        current: weekly[index][1] * 1000,
        previous: weekly[index][0] * 1000,
    })), week);
    const source = "Fictional Resonance chart · demo plays · week ending " + week;
    const questions: Question[] = [];

    chart.forEach(({ title, current, previous }, index) => {
        const base = { source, game: "Chart Wars" as const };
        const first = index % 2 === 0;
        const comparison = chart[(index + 5) % chart.length];
        const number = (value: number) => value.toLocaleString("en-US");

        if (index % 4 === 0) {
            const opponents = chart.filter((song) => song.current < current * 0.9);
            const [second, third] = shuffled(opponents, random)
                .slice(0, 2).sort((left, right) => right.current - left.current);
            const trio = [chart[index], second, third];
            questions.push({
                ...base,
                id: "rank-" + index,
                category: "Rank them",
                prompt: "Which track finished second among these three? "
                    + shuffled(trio, random).map((song) =>
                        song.title + " (" + number(song.current) + " plays)").join(" · "),
                choices: shuffled(trio.map((song) => song.title), random),
                answer: second.title,
                explanation: trio.map((song) => song.title).join(" → ") + " in descending order.",
                hint: "The highest weekly total was " + number(current) + ".",
            });
        } else if (first) {
            questions.push({
                ...base,
                id: "higher-" + index,
                category: "Higher or lower",
                prompt: "“" + title + "” was #" + (index + 1) + ". “" + comparison.title
                    + "” was #" + (chart.indexOf(comparison) + 1) + ". Which had more demo plays?",
                choices: shuffled([title, comparison.title], random),
                answer: current > comparison.current ? title : comparison.title,
                explanation: title + " had " + number(current) + " and " + comparison.title
                    + " had " + number(comparison.current) + ".",
                hint: "Number one has the most plays.",
            });
        }
        const change = current - previous;
        const alternatives = shuffled(chart.filter((entry) =>
            Math.abs(entry.current - current) >= current * 0.1), random);
        questions.push({
            ...base,
            id: "delta-" + index,
            category: "Guess the plays",
            prompt: "“" + title + "” had " + number(previous) + " demo plays last week. It "
                + (change < 0 ? "lost " : "gained ") + number(Math.abs(change))
                + " this week. How many did it get?",
            choices: shuffled([current, ...alternatives.slice(0, 3).map((row) => row.current)], random)
                .map(number),
            answer: number(current),
            explanation: number(previous) + (change < 0 ? " − " : " + ")
                + number(Math.abs(change)) + " = " + number(current) + " plays.",
            hint: "The total starts with " + String(current)[0] + ".",
        });

        if (!first) {
            const rivals = shuffled(chart.filter((row) =>
                Math.abs(row.current - row.previous - change) >= 3000), random);
            const other = rivals[0];
            const growth = (item: Observation) => item.title + " · " + number(item.previous)
                + " → " + number(item.current);
            questions.push({
                ...base,
                id: "growth-" + index,
                category: "Growth battle",
                prompt: "Which had the better change in weekly demo plays? "
                    + growth(chart[index]) + " vs " + growth(other),
                choices: shuffled([title, other.title], random),
                answer: change > other.current - other.previous ? title : other.title,
                explanation: title + " changed by " + number(change) + " and " + other.title
                    + " by " + number(other.current - other.previous) + ".",
                hint: "Compare the differences, including any losses.",
            });
        }
    });
    return questions;
}
