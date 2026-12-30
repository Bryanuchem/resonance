import { useEffect, useRef, useState } from "react";

import type { LibraryState } from "../arcade/ArcadeLibrary";
import { Leaderboard } from "../arcade/Leaderboard";
import { demoRecordings } from "../arcade/library";
import type { Match } from "../arcade/match";
import { newPlayer } from "../arcade/players";
import type { Settings } from "../arcade/players";
import { Recap } from "../arcade/Results";
import { profiles, readSessions, saveSessions, summarize } from "../arcade/scores";
import type { Session } from "../arcade/scores";
import { Setup } from "../arcade/Setup";
import { Stage } from "../arcade/Stage";

import "./arcade.css";

const defaults: Settings = {
    format: "Classic",
    game: "Music IQ",
    mode: "Solo",
    method: "Buzzers",
    difficulty: "Medium",
    rounds: 5,
    seconds: 20,
    clip: 5,
    steals: true,
    speed: false,
    seed: 0,
};

export function ArcadePage() {
    const [settings, configure] = useState(defaults);
    const [library, setLibrary] = useState<LibraryState>({ pool: demoRecordings, filters: {} });
    const [recordings, setRecordings] = useState(demoRecordings);
    const [rows, setRows] = useState([newPlayer(0), newPlayer(1)]);
    const [sessions, setSessions] = useState(readSessions);
    const [match, setMatch] = useState<Match>();
    const [board, showBoard] = useState(false);
    const [issue, report] = useState("");
    const [fullscreen, setFullscreen] = useState(false);
    const room = useRef<HTMLDivElement>(null);
    const active = match && match.phase !== "final";

    useEffect(() => {
        const change = () => setFullscreen(document.fullscreenElement === room.current);
        const refresh = () => setSessions(readSessions());
        document.addEventListener("fullscreenchange", change);
        window.addEventListener("storage", refresh);
        return () => {
            document.removeEventListener("fullscreenchange", change);
            window.removeEventListener("storage", refresh);
        };
    }, []);

    function save(data: Session[]) {
        setSessions(data);
        try {
            saveSessions(data);
            report("");
        } catch {
            report("Browser storage is unavailable. These changes only apply to this tab.");
        }
    }

    function update(next: Match) {
        if (next.phase === "final") save([...sessions, summarize(next)]);
        setMatch(next);
        if (!match || next.phase !== match.phase || next.index !== match.index) {
            if (fullscreen) room.current?.scrollTo(0, 0);
            else if (room.current && room.current.getBoundingClientRect().top < 0) {
                room.current.scrollIntoView({ block: "start" });
            }
        }
    }

    async function toggleFullscreen() {
        try {
            if (fullscreen) await document.exitFullscreen();
            else await room.current?.requestFullscreen();
        } catch {
            report("Fullscreen is unavailable in this browser.");
        }
    }

    return (
        <div ref={room} className="arcade">
            <div className="room-content">
                <header className="room-heading">
                    <div><span className="arc-kicker">RESONANCE / PLAY ROOM</span><h1>Arcade<span className="arc-dot">.</span></h1>
                        {!match && !board && <p>Turn music knowledge into a game night.</p>}</div>
                    <div className="arc-actions">
                        {!active && window.location.pathname !== "/standalone.html" && (
                            <a href="/standalone.html" target="_blank" rel="noreferrer">Open standalone <span aria-hidden="true">→</span></a>
                        )}
                        {!active && (
                            <button onClick={() => showBoard(!board)}>
                                {board ? "Back to game" : "Leaderboard"}
                            </button>
                        )}
                        {active && (
                            <button onClick={() => {
                                if (window.confirm("Leave without saving this game?")) setMatch(undefined);
                            }}>End game</button>
                        )}
                        {document.fullscreenEnabled && (
                            <button onClick={toggleFullscreen}>{fullscreen ? "Exit fullscreen" : "Fullscreen"}</button>
                        )}
                    </div>
                </header>
                {issue && <p role="alert">{issue}</p>}
                {board ? (
                    <Leaderboard sessions={sessions} settings={match?.settings ?? settings} update={save} />
                ) : !match ? (
                    <Setup
                        settings={settings}
                        configure={configure}
                        rows={rows}
                        setRows={setRows}
                        begin={update}
                        recordings={recordings}
                        setRecordings={setRecordings}
                        library={library}
                        setLibrary={setLibrary}
                        profiles={profiles(sessions)}
                    />
                ) : match.phase === "final" ? (
                    <Recap match={match} reset={() => setMatch(undefined)} />
                ) : (
                    <Stage match={match} update={update} />
                )}
            </div>
        </div>
    );
}
