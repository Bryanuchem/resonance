import { useMemo, useRef, useState } from "react";

import { ArcadeLibrary, type LibraryState } from "./ArcadeLibrary";
import { artistPacks, communityPack, historicalRanks } from "./chartData.ts";
import { validatePack, type ChartPack } from "./chartPacks.ts";
import { knowledgePacks, type KnowledgePack } from "./releases.ts";
import { buildDeck, isAudioGame } from "./deck.ts";
import { createMatch } from "./match.ts";
import type { Match } from "./match";
import { defaultKeys, difficulties, formats, methods, modes, newPlayer, resolvePlayers } from "./players.ts";
import type { Player, Profile, Settings } from "./players";
import { games } from "./types.ts";
import type { Game, Recording } from "./types";

const catalogue: Record<Game, [string, string]> = {
    "Music IQ": ["IQ", "Test your music knowledge."],
    "Chart Wars": ["↗", "Real chart positions and community listening statistics."],
    "Name That Tune": ["♫", "Recognise a track from a random clip."],
    "Who Sang It": ["♬", "Match the recording to its artist."],
    "One Second Challenge": ["1″", "A single second to recognise each track."],
    "Music Auction": ["↓", "Bid down the clip length. The lowest bid gets the floor."],
    "Party Mix": ["✳", "Build your own mix of trivia, charts and audio rounds."],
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
    const [importedChart, importChart] = useState<ChartPack>();
    const [starting,setStarting] = useState(false);
    const busy = useRef(false);
    const chartInput = useRef<HTMLInputElement>(null);
    const partyGames: Game[] = settings.partyGames ?? ["Music IQ", "Chart Wars", "Name That Tune"];
    const includes = (g: Game) => settings.game === g || (settings.game === "Party Mix" && partyGames.includes(g));
    const chartMode = settings.chartMode ?? "Community listens";
    const artistChart = artistPacks.find(p=>p.id===settings.artistChart)??artistPacks[0];
    const hasTrivia = includes("Music IQ");
    const hasCharts = includes("Chart Wars");
    async function readChart(file: File) {
        try {
            if (file.size > 1_000_000) throw new Error("Chart files must be under 1 MB.");
            const pack = validatePack(JSON.parse(await file.text()));
            importChart(pack);
            set({ chartMode: "Imported snapshot" });
        } catch (err) {
            report(err instanceof Error ? err.message : "Invalid chart snapshot.");
        }
    }
    const { game, mode } = settings;
    const solo = mode === "Solo";
    const auction = game === "Music Auction";
    const audio = isAudioGame(game) || (game === "Party Mix" && partyGames.some(isAudioGame));
    const hot = settings.format === "Hot Seat";
    const elimination = settings.format === "Last Player Standing";
    const visible = solo ? rows.slice(0, 1) : rows;
    const configuration = useRef<HTMLElement>(null);
    const minClip = game === "Music Auction" ? 15 : game === "One Second Challenge" ? 1 : settings.clip;
    const eligible = useMemo(()=>recordings.filter(r=>r.duration===undefined || r.duration>=minClip),[recordings,minClip]);
    const deckSize = useMemo(()=>{
        try {
            return buildDeck({...settings, game, recordings:eligible, rounds:1, seed:0, chartMode, importedChart,partyGames,artistChart:artistChart.id}).length;
        } catch {return 0;}
    },[settings,game,eligible,chartMode,importedChart,partyGames,artistChart.id]);
    const enough = deckSize >= (hot ? 1 : settings.rounds);
    const buzzer = !solo && settings.method === "Buzzers" && !auction;
    const steals = !solo && mode !== "Co-op" && settings.method !== "Pass & play" && !auction;

    function set(change: Partial<Settings>) {
        report("");
        if (change.format === "Hot Seat") {
            change.mode = "Solo";
            if (game !== "Music IQ" && game !== "Chart Wars") change.game = "Music IQ";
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

    async function start() {
        if (busy.current || props.library.scanning) return;
        busy.current=true;setStarting(true);
        try {
            const seed = crypto.getRandomValues(new Uint32Array(1))[0];
            if (settings.fromYear && settings.toYear && settings.fromYear > settings.toYear) throw new Error("Choose an ordered year range.");
            const deck = buildDeck({ ...settings, game, recordings: eligible, rounds: hot ? 1 : settings.rounds, seed,
                chartMode, importedChart, partyGames, artistChart:artistChart.id });
            const scope = JSON.stringify({
                knowledge: hasTrivia ? [settings.knowledgePack ?? "All music", settings.fromYear, settings.toYear] : null,
                chart: hasCharts ? [chartMode, chartMode === "Imported snapshot" ? importedChart : chartMode === "Community listens" ? communityPack.id : chartMode === "Artist catalogue" ? artistChart.id : chartMode === "Historical positions" ? ["historical-v1",settings.fromYear,settings.toYear] : "practice-v1"] : null,
                audio: audio ? eligible.map(r=>r.id).sort() : null,
                mix: game === "Party Mix" ? [...partyGames].sort() : null,
            });
            const digest = new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(scope)));
            const poolKey = Array.from(digest,b=>b.toString(16).padStart(2,"0")).join("");
            const rules: Settings = {
                ...settings,
                seed, poolKey, chartMode, partyGames, artistChart:artistChart.id,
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
        } finally {busy.current=false;setStarting(false);}
    }

    return (
        <div className="arc-setup">
            <section className="arc-panel arc-games" aria-label="Game selection">
                <span className="arc-label">Game library</span>
                <h2>Choose your challenge</h2>
                <p>Knowledge, charts and listening games. Solo or with friends.</p>
                {games.map((title) => (
                    <button
                        type="button"
                        key={title}
                        aria-label={title}
                        aria-pressed={game === title}
                        onClick={() => {
                            const reset = (hot && (isAudioGame(title) || title === "Party Mix"))
                                || (elimination && title === "Music Auction");
                            set({ game: title, format: reset ? "Classic" : settings.format });
                            if (window.matchMedia("(max-width: 65rem)").matches) requestAnimationFrame(()=>{
                                configuration.current?.scrollIntoView({block:"start",behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
                            });
                        }}
                    >
                        <span aria-hidden="true">{title==="Chart Wars" ?
                            <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4v16h16M7 15l5-5 3 3 5-7M15 6h5v5"/></svg>
                            : catalogue[title][0]}</span>
                        <div className="arc-game-copy"><strong>{title}</strong><small>{catalogue[title][1]}</small></div>
                    </button>
                ))}
            </section>
            <section ref={configuration} className="arc-panel arc-form">
                <span className="arc-label">Match setup</span>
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
                {game === "Party Mix" && <section className="arc-pool-config">
                    <h3>Mix your rounds</h3>
                    <div className="arc-actions">
                        {games.filter(g => g !== "Party Mix" && g !== "Music Auction").map(g => <button key={g}
                            aria-pressed={partyGames.includes(g)} onClick={() => set({partyGames: partyGames.includes(g) ? partyGames.filter(x=>x!==g) : [...partyGames,g]})}>{g}</button>)}
                    </div>
                </section>}
                {(hasTrivia || hasCharts) && <section className="arc-pool-config">
                    <h3>Question library</h3>
                    <div className="arc-settings">
                        {hasTrivia && <label>Music collection
                            <select value={settings.knowledgePack ?? "All music"} onChange={e=>set({knowledgePack:e.target.value as KnowledgePack})}>
                                {knowledgePacks.map(pack=><option key={pack}>{pack}</option>)}
                            </select>
                        </label>}
                        {(hasTrivia || (hasCharts && chartMode==="Historical positions")) && <>
                            <label>From year <input type="number" min={1900} max={2026} placeholder="Any" value={settings.fromYear ?? ""} onChange={e=>set({fromYear:e.target.value ? Number(e.target.value):undefined})}/></label>
                            <label>Through year <input type="number" min={1900} max={2026} placeholder="Any" value={settings.toYear ?? ""} onChange={e=>set({toYear:e.target.value ? Number(e.target.value):undefined})}/></label>
                        </>}
                        {hasCharts && <label>Chart source
                            <select value={chartMode} onChange={e=>set({chartMode:e.target.value as Settings["chartMode"]})}>
                                {["Community listens","Artist catalogue","Historical positions","Practice chart","Imported snapshot"].map(mode=><option key={mode}>{mode}</option>)}
                            </select>
                        </label>}
                        {hasCharts && chartMode==="Artist catalogue" && <label>Artist collection
                            <select value={artistChart.id} onChange={e=>set({artistChart:e.target.value})}>
                                {artistPacks.map(p=><option key={p.id} value={p.id}>{p.name.split(" · ")[1]}</option>)}
                            </select>
                        </label>}
                    </div>
                    {hasTrivia && <p className="arc-note">MusicBrainz and Wikidata release facts · offline collection · choose an era and artist group.</p>}
                    {hasCharts && <p className="arc-note">{chartMode==="Community listens" ?
                        `${communityPack.rows.length} distinct recordings · ListenBrainz public community listens · ${communityPack.from} – ${communityPack.to}. Not global streaming totals.` :
                        chartMode==="Artist catalogue" ? `${artistChart.rows.length} catalogue recordings · cumulative ListenBrainz community listens observed ${artistChart.retrieved}. Not global streams.` :
                        chartMode==="Historical positions" ? `${historicalRanks.length} dated Billboard Hot 100 observations · Wikidata, with references.` :
                        chartMode==="Practice chart" ? "Fictional numbers for practice only." :
                        importedChart ? `${importedChart.name} · ${importedChart.rows.length} observations · ${importedChart.from} – ${importedChart.to}` : "Choose a JSON snapshot of permitted, independently sourced observations."}</p>}
                    {hasCharts && chartMode==="Imported snapshot" && <>
                        <input ref={chartInput} type="file" hidden accept=".json" aria-label="Chart snapshot" onChange={e=>{if(e.target.files?.[0])void readChart(e.target.files[0]);e.target.value="";}}/>
                        <button onClick={()=>chartInput.current?.click()}>Import chart snapshot</button>
                    </>}
                </section>}
                {audio && (
                    <ArcadeLibrary
                        recordings={recordings}
                        onChange={setRecordings}
                        library={props.library}
                        setLibrary={props.setLibrary}
                    />
                )}
                <span className="arc-label">{solo ? "Your name" : "Players"}</span>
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
                <div className="arc-readiness" role="status"><span>{deckSize} available rounds</span><strong>{enough ? "Ready to play" : "Widen the pool or choose fewer rounds"}</strong></div>
                <p className="arc-note">100 points per correct answer · 50 with a hint
                    {!hot && settings.speed && " · Up to 10 extra for speed"}</p>
                {error && <p role="alert">{error}</p>}
                <button className="arc-primary" disabled={starting || props.library.scanning || !enough} onClick={()=>void start()}>{starting ? "Preparing game…" : "Start game"}</button>
            </section>
        </div>
    );
}
