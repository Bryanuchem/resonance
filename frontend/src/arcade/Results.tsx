import { hasNext, isPassing, leaders, standings } from "./match.ts";
import { target } from "./scores.ts";
import type { Match } from "./match";

export function ScoreStrip({ match }: { match: Match }) {
    const conceal = isPassing(match) && match.phase !== "reveal";
    return (
        <div className="arc-scores" aria-label="Scores">
            {standings(match, !conceal).map((side) => (
                <div key={side.id} className={side.players.some((p) => p.id === match.active?.id) ? "on" : ""}>
                    <span>{side.name}</span>
                    <strong>{side.out ? "Out" : side.points}</strong>
                </div>
            ))}
        </div>
    );
}

interface RevealProps {
    match: Match;
    toggle: (index: number) => void;
    advance: () => void;
}

export function Reveal({ match, toggle, advance }: RevealProps) {
    const question = match.deck[match.index];
    const players = match.sides.flatMap((side) => side.players);
    const next = match.index + 1 < match.settings.rounds ? "Next round" : "Play tie-break";
    return (
        <>
            <span className="arc-label">The answer</span>
            <h2>{question.answer}</h2>
            <p>{question.explanation}</p>
            <p className="arc-note">
                {question.sourceUrl ? (
                    <a href={question.sourceUrl} target="_blank" rel="noreferrer">
                        {question.source} ↗
                    </a>
                ) : question.source}
            </p>
            {!match.attempts.length && <p>No answer recorded.</p>}
            {match.attempts.map((answer, index) => (
                <div key={answer.playerId} className="arc-verdict">
                    <span>
                        {players.find((p) => p.id === answer.playerId)?.name}
                        {" · "}{answer.choice}
                    </span>
                    <strong>+{answer.points}</strong>
                    <button onClick={() => toggle(index)}>
                        {answer.correct ? "Mark wrong" : "Mark correct"}
                    </button>
                </div>
            ))}
            <button className="arc-primary" onClick={advance}>{hasNext(match) ? next : "Finish game"}</button>
        </>
    );
}

export function Recap({ match, reset }: { match: Match; reset: () => void }) {
    const scores = standings(match);
    const rounds = [...match.previous, { question: match.deck[match.index], attempts: match.attempts }];
    const solo = scores.length === 1;
    const headline = solo
        ? scores[0].points >= target(match) ? "Target reached" : "Game complete"
        : leaders(match).length > 1 ? "Shared first place" : scores[0].name + " wins!";
    return (
        <section className="arc-panel arc-recap">
            <span className="arc-label">{match.settings.game} / Final score</span>
            <h2>{headline}</h2>
            {solo && <p>Target · {target(match)} points</p>}
            <div className="arc-podium">
                {scores.map((side) => (
                    <div key={side.id}>
                        <span>
                            {side.out ? "Out" : "#" + (scores.findIndex((other) => other.points === side.points) + 1)}
                            {" · "}{side.name}
                        </span>
                        <strong>{side.points} pts</strong>
                        <span>{side.correct} correct</span>
                    </div>
                ))}
            </div>
            <button className="arc-primary" onClick={reset}>Play again</button>
            <details>
                <summary>Round recap · {rounds.length} questions</summary>
                {rounds.map(({ question, attempts }, index) => (
                    <p key={question.id}>
                        {index + 1}. {question.prompt} · <strong>{question.answer}</strong>
                        {" · "}{attempts.reduce((total, answer) => total + answer.points, 0)} pts
                    </p>
                ))}
            </details>
        </section>
    );
}
