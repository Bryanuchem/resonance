import { useState } from "react";

import { ArcadeLibrary, type LibraryState } from "./ArcadeLibrary";
import { buildDeck, isAudioGame } from "./deck.ts";
import { createMatch } from "./match.ts";
import type { Match } from "./match";
import { defaultKeys, difficulties, formats, methods, modes, newPlayer, resolvePlayers } from "./players.ts";
import type { Player, Profile, Settings } from "./players";
import { games } from "./types.ts";
import type { Game, Recording } from "./types";

const catalogue: Record<Game, [string, string]> = {
    "Music IQ": ["IQ", "Test your music knowledge."],
    "Chart Wars": ["↗", "Read the numbers in a fictional chart challenge."],
    "Name That Tune": ["♫", "Recognise a track from a random clip."],
    "Who Sang It": ["♬", "Match the recording to its artist."],
    "One Second Challenge": ["1″", "A single second to recognise each track."],
    "Music Auction": ["↓", "Bid down the clip length. The lowest bid gets the floor."],
    "Party Mix": ["✳", "Shuffle trivia, charts and audio rounds."],
};

interface SetupProps {
    settings: Settings;
    configure: (next: Settings) => void;
    rows: Player[];
    setRows: (rows: Player[]) => void;
    recordings: Recording[];
    setRecordings: (items: Recording[]) => void;
    library: LibraryState;
    setLibrary: (state: LibraryState) => void;
    profiles: Profile[];
    begin: (match: Match) => void;
}

export function Setup(props: SetupProps) {
    const { settings, configure, rows, setRows, recordings, setRecordings, profiles, begin } = props;
    const [error, report] = useState("");
    const { game, mode } = settings;
    const solo = mode === "Solo";
    const auction = game === "Music Auction";
    const audio = isAudioGame(game) || game === "Party Mix";
    const hot = settings.format === "Hot Seat";
    const elimination = settings.format === "Last Player Standing";
    const visible = solo ? rows.slice(0, 1) : rows;
    const buzzer = !solo && settings.method === "Buzzers" && !auction;
    const steals = !solo && mode !== "Co-op" && settings.method !== "Pass & play" && !auction;

    function set(change: Partial<Settings>) {
        report("");
        if (change.format === "Hot Seat") {
            change.mode = "Solo";
            if (audio) change.game = "Music IQ";
        }
        if (change.format === "Last Player Standing") {
            change.mode = "Versus";
            change.method = "Pass & play";
            if (auction) change.game = "Music IQ";
        }
        if (change.mode && change.mode !== "Solo" && rows.length === 1) {
            setRows([...rows, newPlayer(1)]);
        }
        configure({ ...settings, ...change });
    }

    function edit(index: number, change: Partial<Player>) {
        report("");
        setRows(rows.map((row, i) => i === index ? { ...row, ...change } : row));
    }

    function start() {
        try {
            const seed = crypto.getRandomValues(new Uint32Array(1))[0];
            const deck = buildDeck({ game, recordings, rounds: hot ? 1 : settings.rounds, seed });
            const rules: Settings = {
                ...settings,
                seed,
                method: solo || auction ? "Turns" : settings.method,
                speed: !hot && settings.speed,
                steals: steals && settings.steals,
                seconds: hot ? 60 : settings.seconds,
                rounds: hot ? deck.length : settings.rounds,
                clip: game === "One Second Challenge" ? 1 : settings.clip,
            };
            const players = resolvePlayers(visible, profiles, rules);
            setRows([...players, ...rows.slice(players.length)]);
            begin(createMatch(rules, players, deck));
        } catch (reason) {
            report(reason instanceof Error ? reason.message : "Could not start a game.");
        }
    }

    return (
        <div className="arc-setup">
            <section className="arc-panel arc-games" aria-label="Game selection">
                <span className="arc-label">01 / Pick a game</span>
                {games.map((title) => (
                    <button
                        type="button"
                        key={title}
                        aria-pressed={game === title}
                        onClick={() => {
                            const reset = (hot && (isAudioGame(title) || title === "Party Mix"))
                                || (elimination && title === "Music Auction");
                            set({ game: title, format: reset ? "Classic" : settings.format });
                        }}
                    >
                        <span aria-hidden="true">{catalogue[title][0]}</span>
                        {title}
                    </button>
                ))}
            </section>
            <section className="arc-panel arc-form">
                <span className="arc-label">02 / Set the rules</span>
                <h2>{game}</h2>
                <p>{catalogue[game][1]}</p>

                <div className="arc-formats">
                    {formats.map((item) => (
                        <button
                            key={item}
                            aria-pressed={item === settings.format}
                            onClick={() => set({ format: item })}
                        >
                            {item}
                        </button>
                    ))}
                </div>
                {hot && (
                    <p>
                        Solo sprint · Get as many answers right as you can in 60 seconds.
                        Music IQ and Chart Wars only.
                    </p>
                )}
                {elimination && (
                    <p>
                        Pass the device. A miss knocks you out unless everybody misses.
                        Last player wins.
                    </p>
                )}
                {!elimination && !hot && <div className="arc-modes">
                    {modes.map((item) => (
                        <button
                            key={item}
                            aria-pressed={mode === item}
                            onClick={() => set({ mode: item })}
                        >
                            {item}
                        </button>
                    ))}
                </div>}
                {auction && solo && <p>Choose Versus or Teams to bid against friends.</p>}
                {!hot && <div className="arc-settings">
                    {!solo && !auction && !elimination && (
                        <label>Answer style
                            <select aria-label="Answer style" value={settings.method} onChange={(event) => {
                                set({ method: event.target.value as Settings["method"] });
                            }}>
                                {methods.map((option) => <option key={option}>{option}</option>)}
                            </select>
                        </label>
                    )}
                    <label>Rounds
                        <select
                            aria-label="Rounds"
                            value={settings.rounds}
                            onChange={(event) => set({ rounds: +event.target.value })}
                        >
                            {[1, 3, 5, 10, 15, 20].map((number) => <option key={number}>{number}</option>)}
                        </select>
                    </label>
                    <label>Difficulty
                        <select
                            value={settings.difficulty}
                            onChange={(event) => {
                                const difficulty = event.target.value as Settings["difficulty"];
                                const index = difficulties.indexOf(difficulty);
                                set({ difficulty, seconds: [30, 20, 15, 10, 5][index], clip: [10, 5, 3, 1, 0.5][index] });
                            }}
                        >
                            {difficulties.map((item) => <option key={item}>{item}</option>)}
                        </select>
                    </label>
                    <label>Timer
                        <select value={settings.seconds} onChange={(event) => set({ seconds: +event.target.value })}>
                            {[5, 10, 15, 20, 30, 60].map((n) => <option key={n} value={n}>{n}s</option>)}
                        </select>
                    </label>
                    {audio && game !== "One Second Challenge" && (!auction || solo) && (
                        <label>Clip length
                            <select value={settings.clip} onChange={(event) => set({ clip: +event.target.value })}>
                                {[0.5, 1, 3, 5, 10, 15].map((n) => <option key={n} value={n}>{n}s</option>)}
                            </select>
                        </label>
                    )}
                </div>}
                {!hot && <div className="arc-actions">
                    <label>
                        <input type="checkbox" checked={settings.speed}
                            onChange={(event) => set({ speed: event.target.checked })} />
                        Speed bonus
                    </label>
                    {steals && (
                        <label>
                            <input type="checkbox" checked={settings.steals}
                                onChange={(event) => set({ steals: event.target.checked })} />
                            Allow steals
                        </label>
                    )}
                </div>}
                {audio && (
                    <ArcadeLibrary
                        recordings={recordings}
                        onChange={setRecordings}
                        library={props.library}
                        setLibrary={props.setLibrary}
                    />
                )}
                <span className="arc-label">03 / {solo ? "Your name" : "Players"}</span>
                {visible.map((player, index) => (
                    <div className="arc-player" key={index}>
                        <span aria-hidden="true">{index + 1}</span>
                        <input
                            aria-label={`Player ${index + 1} name`}
                            value={player.name}
                            placeholder="Enter name"
                            maxLength={24}
                            onChange={(event) => edit(index, { name: event.target.value, id: "" })}
                        />
                        {!!profiles.length && (
                            <select
                                aria-label={`Saved player ${index + 1}`}
                                value={player.id}
                                onChange={(event) => {
                                    const saved = profiles.find((entry) => entry.id === event.target.value);
                                    edit(index, saved ?? { id: "", name: "" });
                                }}
                            >
                                <option value="">New player</option>
                                {profiles.map((entry) => (
                                    <option key={entry.id} value={entry.id}>{entry.name}</option>
                                ))}
                            </select>
                        )}
                        {buzzer && (
                            <label>Buzzer
                                <input
                                    value={player.key}
                                    aria-label={`Player ${index + 1} buzzer`}
                                    maxLength={1}
                                    onFocus={(event) => event.target.select()}
                                    onChange={(event) => edit(index, { key: event.target.value.toUpperCase() })}
                                />
                            </label>
                        )}
                        {mode === "Teams" && (
                            <select
                                aria-label={`Player ${index + 1} team`}
                                value={player.team}
                                onChange={(event) => edit(index, { team: event.target.value })}
                            >
                                <option>Mint</option>
                                <option>Gold</option>
                            </select>
                        )}
                        {!solo && rows.length > 2 && (
                            <button aria-label={`Remove player ${index + 1}`}
                                onClick={() => setRows(rows.filter((_, i) => i !== index))}>×</button>
                        )}
                    </div>
                ))}
                {!solo && rows.length < defaultKeys.length && (
                    <button onClick={() => {
                        const player = newPlayer(rows.length);
                        player.key = defaultKeys.find((key) => !rows.some((row) => row.key === key)) ?? player.key;
                        setRows([...rows, player]);
                    }}>+ Add player</button>
                )}
                <p className="arc-note">100 points per correct answer · 50 with a hint
                    {!hot && settings.speed && " · Up to 10 extra for speed"}</p>
                {error && <p role="alert">{error}</p>}
                <button className="arc-primary" onClick={start}>Start game</button>
            </section>
        </div>
    );
}
