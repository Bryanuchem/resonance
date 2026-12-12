import { chartQuestions } from "./charts.ts";
import { eligibleRecordings } from "./library.ts";
import { randomSource, shuffled } from "./random.ts";
import { releaseQuestions } from "./releases.ts";
import type { DeckOptions, Game, Question, Recording } from "./types";

export function isAudioGame(game: Game) {
    return !["Music IQ", "Chart Wars", "Party Mix"].includes(game);
}

function audioQuestions(game: Game, pool: Recording[], random: () => number) {
    const cards: Question[] = [];
    const byArtist = game === "Who Sang It";
    const eligible = pool.filter((song) => (song.file || song.melody) && (!byArtist || song.artist));
    const answers = new Map<string, string>();
    for (const song of eligible) {
        const label = byArtist ? song.artist : song.title;
        answers.set(label.toLowerCase(), label);
    }
    if (answers.size < 2) return cards;

    for (const recording of eligible) {
        const answer = byArtist ? recording.artist : recording.title;
        const distractors = [...answers.values()].filter((label) =>
            label.toLowerCase() !== answer.toLowerCase());
        cards.push({
            game, answer, recording,
            id: "clip-" + recording.id,
            category: game,
            prompt: byArtist ? "Who made this track?" : "Which track is playing?",
            choices: shuffled([answer, ...shuffled(distractors, random).slice(0, 3)], random),
            source: recording.source,
            hint: "The answer starts with “" + answer[0] + "”.",
            explanation: [recording.artist, recording.title].filter(Boolean).join(" — "),
        });
    }
    return cards;
}

export function buildDeck({ game, seed, rounds, recordings, filters }: DeckOptions): Question[] {
    if (!Number.isInteger(rounds) || rounds < 1) throw new Error("Choose a positive round count.");
    const random = randomSource(seed);
    const pool = eligibleRecordings(recordings, filters);
    const draw = (type: Game) => {
        if (type === "Chart Wars") return chartQuestions(random);
        if (type === "Music IQ") return releaseQuestions(random);
        return audioQuestions(type, pool, random);
    };
    const cards: Question[] = [];
    if (game === "Party Mix") {
        const groups = ["Music IQ", "Chart Wars", "Name That Tune"] as const;
        const piles = groups.map((type) => shuffled(draw(type), random));
        while (piles.some((pile) => pile.length)) {
            for (const pile of shuffled(piles, random)) {
                const next = pile.pop();
                if (next) cards.push(next);
            }
        }
    } else {
        cards.push(...shuffled(draw(game), random));
    }
    if (cards.length < rounds) {
        const hint = isAudioGame(game)
            ? "Include at least two distinct " + (game === "Who Sang It" ? "artists" : "titles")
                + " and enough tracks for every round. Try widening your filters."
            : "Choose fewer rounds.";
        throw new Error(cards.length + " eligible rounds. " + hint);
    }
    return cards;
}
