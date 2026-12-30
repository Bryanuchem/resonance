import { useEffect, useRef, useState } from "react";

import { ClipPlayer } from "./audio.ts";
import { advance, available, clipLength, isAuction, isPassing, timeLeft, turn } from "./match.ts";
import type { Action, Match } from "./match";
import { Reveal, ScoreStrip } from "./Results";
import { target } from "./scores.ts";

interface StageProps {
    match: Match;
    update: (match: Match) => void;
}

function countdown(match: Match) {
    return timeLeft(match, performance.now()) / 1000;
}

function Clock({ match, expire }: { match: Match; expire: () => void }) {
    const [left, setLeft] = useState(() => countdown(match));
    const timeout = useRef(expire);
    timeout.current = expire;
    useEffect(() => {
        const interval = setInterval(() => {
            const remaining = countdown(match);
            setLeft(remaining);
            if (remaining === 0) timeout.current();
        }, 80);
        return () => clearInterval(interval);
    }, [match.started, match.settings.seconds]);

    return (
        <div className="arc-clock">
            <progress aria-label="Time remaining" max={match.settings.seconds} value={left} />
            <strong>{Math.ceil(left)}s</strong>
        </div>
    );
}

interface RoundProps {
    match: Match;
    send: (action: Action) => void;
}

function Auction({ match, send }: RoundProps) {
    const [seconds, setSeconds] = useState(5);
    return (
        <>
            <h2>How few seconds?</h2>
            <p>{match.bid
                ? `${match.bid.player.name} leads at ${match.bid.seconds}s. Bid lower or lock it in.`
                : "Set a clip length, then choose the bidder. The lowest bid gets one attempt."}</p>
            {match.bid?.seconds !== 1 && (
                <>
                    <label>Bid in seconds
                        <select value={seconds} onChange={(event) => setSeconds(+event.target.value)}>
                            {[1, 2, 3, 5, 10, 15].filter((n) => n < (match.bid?.seconds ?? 16))
                                .map((n) => <option key={n}>{n}</option>)}
                        </select>
                    </label>
                    <div className="arc-actions">
                        {available(match).flatMap((side) => side.players).map((player) => (
                            <button key={player.id} onClick={() => {
                                send({ type: "bid", seconds, player });
                                setSeconds([10, 5, 3, 2, 1].find((n) => n < seconds) ?? 1);
                            }}>{player.name} bids {seconds}s</button>
                        ))}
                    </div>
                </>
            )}
        </>
    );
}

function Ready({ match, send }: RoundProps) {
    const assigned = isPassing(match) || match.settings.method === "Turns";
    const auction = isAuction(match);
    const audio = !!match.deck[match.index].recording;
    const solo = match.settings.mode === "Solo";
    const players = available(match).flatMap((side) => side.players);
    const pass = isPassing(match) && !solo;
    return (
        <>
            {auction ? <Auction match={match} send={send} /> : (
                <>
                    <h2>{assigned && !solo ? `${turn(match)?.name}, you're up` : "Ready to play?"}</h2>
                    {pass && <p>Pass the device. Keep your answer private until the reveal.</p>}
                    {!solo && match.settings.method === "Buzzers" && (
                        <div className="arc-actions">
                            {players.map((p) => <span key={p.id}><kbd>{p.key}</kbd> {p.name}</span>)}
                        </div>
                    )}
                    {!solo && match.settings.method === "Host" && <p>Pick a speaker and judge their answer aloud.</p>}
                    {match.sides.length === 1 && <p>Target · {target(match)} pts</p>}
                </>
            )}
            <button
                className="arc-primary"
                disabled={auction && !match.bid}
                onClick={() => send({ type: "start", now: performance.now() })}
            >
                {audio ? `Play ${clipLength(match)}s clip` : "Show question"}
            </button>
        </>
    );
}

function Live({ match, send, replay }: RoundProps & { replay?: () => void }) {
    const { active, settings } = match;
    const question = match.deck[match.index];
    const host = settings.method === "Host" && !isAuction(match) && settings.mode !== "Solo";
    const buzz = !active && !host;
    const eligible = available(match).flatMap((side) => side.players);
    const previous = match.previous.at(-1);
    const answer = (choice: string, verdict?: boolean) => {
        send({ type: "answer", choice, now: performance.now(), verdict });
    };

    useEffect(() => {
        function onKey(event: KeyboardEvent) {
            if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
            if (buzz) {
                const player = eligible.find((entry) => entry.key === event.key.toUpperCase());
                if (player) {
                    event.preventDefault();
                    send({ type: "buzz", player, now: performance.now() });
                }
            } else if (!host && /^[1-9]$/.test(event.key)) {
                const choice = question.choices[+event.key - 1];
                if (choice) answer(choice);
            }
        }
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    });

    return (
        <>
            <Clock match={match} expire={() => send({ type: "timeout", now: performance.now() })} />
            {settings.format === "Hot Seat" && previous && (
                <p role="status">Last answer · {previous.question.answer} · +{previous.attempts[0].points}</p>
            )}
            <h2>{question.prompt}</h2>
            {question.game==="Chart Wars" && <div className="arc-chart-context">{question.source}</div>}
            <p aria-live="polite">
                {active ? `${active.name} to answer` : host ? "Who’s answering?"
                    : match.attempts.length ? "Steal the round" : "Buzz in to answer"}
            </p>
            {!active ? (
                <div className="arc-options">
                    {eligible.map((player) => (
                        <button
                            key={player.id}
                            onClick={() => send({ type: "buzz", player, now: performance.now() })}
                        >
                            {buzz && <kbd>{player.key}</kbd>}{player.name}
                        </button>
                    ))}
                </div>
            ) : host ? (
                <div className="arc-options">
                    <button onClick={() => answer("Spoken answer", true)}>Correct</button>
                    <button onClick={() => answer("Spoken answer", false)}>Incorrect</button>
                </div>
            ) : (
                <div className="arc-options">
                    {question.choices.map((choice, i) => (
                        <button key={choice} onClick={() => answer(choice)}>
                            <kbd>{i + 1}</kbd>{choice}
                        </button>
                    ))}
                </div>
            )}
            <div className="arc-actions">
                {match.hinted
                    ? <span>Hint · {question.hint}</span>
                    : <button onClick={() => send({ type: "hint" })}>Hint −50 pts</button>}
                {match.hinted && replay && <button onClick={replay}>Hear a longer hint</button>}
                <button onClick={() => active
                    ? answer("Passed", false) : send({ type: "skip" })}>
                    {active ? "Pass" : "Skip round"}
                </button>
            </div>
        </>
    );
}

export function Stage({ match, update }: StageProps) {
    const [audio] = useState(() => new ClipPlayer());
    const [error, report] = useState("");
    const [preparing, setPreparing] = useState(false);
    const current = useRef(match);
    current.current = match;
    const request = useRef(0);
    useEffect(() => () => {
        request.current++;
        audio.dispose();
    }, [audio]);

    async function startClip(next: Match) {
        const token = ++request.current;
        const recording = match.deck[match.index].recording!;
        setPreparing(true);
        try {
            const progressive = ["Name That Tune","Who Sang It"].includes(match.deck[match.index].game);
            const anchor = progressive ? Math.min(15, Math.max(clipLength(match), clipLength(match)*2)) : undefined;
            await audio.play(recording, clipLength(match), match.settings.seed + match.index, anchor);
            if (request.current !== token) return;
            const live = { ...next, started: performance.now() };
            current.current = live;
            update(live);
        } catch (reason) {
            if (request.current !== token) return;
            const message = reason instanceof Error ? reason.message : "Could not play the clip.";
            report(message + " The timer has not started.");
        } finally {
            if (request.current === token) setPreparing(false);
        }
    }

    function send(action: Action) {
        if (preparing || current.current !== match) return;
        const next = advance(match, action);
        if (next === match) return;
        if (action.type !== "hint") {
            report("");
            audio.stop();
        }
        if (match.deck[match.index].recording && action.type === "start") {
            void startClip(next);
            return;
        }
        current.current = next;
        update(next);
    }

    const { index, settings, phase } = match;
    const tie = index >= settings.rounds;
    const question = match.deck[index];
    return (
        <div className="arc-stage">
            <ScoreStrip match={match} />
            <section className="arc-panel arc-round">
                <span className="arc-label">
                    {tie ? `Tie-break ${index - settings.rounds + 1}` : `Round ${index + 1} / ${settings.rounds}`}
                    {settings.format !== "Classic" && " · " + settings.format}
                    {" · "}{question.game}{question.game !== question.category && " · " + question.category}
                </span>
                {phase === "live" && <Live match={match} send={send} replay={question.recording && ["Name That Tune","Who Sang It"].includes(question.game) ?
                    ()=>{const seconds=Math.min(15,clipLength(match)*2,question.recording!.duration??15);
                        void audio.play(question.recording!,seconds,settings.seed+index,seconds).catch(()=>report("The longer hint could not play."));} : undefined} />}
                {error && <p role="alert">{error}</p>}
                {preparing && <p role="status">Preparing clip…</p>}
                {error && phase === "ready" && match.deck.length > settings.rounds && (
                    <button onClick={() => {
                        const deck = match.deck.filter((_, position) => position !== index);
                        report("");
                        update({ ...match, deck, bid: undefined });
                    }}>Replace unavailable clip</button>
                )}
                {!preparing && (phase === "ready" || phase === "pass") && (
                    <Ready match={match} send={send} />
                )}
                {phase === "reveal" && <Reveal
                    match={match}
                    toggle={(index) => send({ type: "correct", index })}
                    advance={() => send({ type: "next" })}
                />}
            </section>
        </div>
    );
}
