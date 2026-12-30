import { useState } from "react";

import { leaderboard } from "./scores.ts";
import type { Session } from "./scores";
import type { Settings } from "./players";

interface Props {
    sessions: Session[];
    settings: Settings;
    update: (sessions: Session[]) => void;
}

function exportResults(sessions: Session[]) {
    const data = new Blob([JSON.stringify(sessions, null, 4)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(data);
    link.download = "arcade-results.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function Leaderboard({ sessions, settings, update }: Props) {
    const [selected, select] = useState("");
    const rules = sessions.find((session) => session.id === selected)?.settings ?? settings;
    const entries = leaderboard(sessions, rules);

    function clear(id?: string) {
        const message = id ? "Delete this player's results across all games?" : "Erase all saved results?";
        if (!window.confirm(message)) return;
        if (!id) return update([]);
        update(sessions.map((session) => ({
            ...session,
            results: session.results.filter((record) => record.id !== id),
        })).filter((session) => session.results.length));
    }

    return (
        <section className="arc-panel arc-leader">
            <span className="arc-label">Saved on this device</span>
            <h2>Leaderboard</h2>
            <select
                aria-label="Match settings"
                value={selected}
                onChange={(event) => select(event.target.value)}
            >
                <option value="">Current settings</option>
                {sessions.slice().reverse().map((session) => (
                    <option key={session.id} value={session.id}>
                        {new Date(session.date).toLocaleString()} · {session.settings.game} · {session.settings.mode}
                    </option>
                ))}
            </select>
            <p>
                {rules.game} · {rules.format} · {rules.mode} · {rules.method} · {rules.difficulty} · {rules.rounds} rounds
                {" · "}{rules.seconds}s timer · {rules.clip}s clips
                {rules.speed && " · Speed bonus"}{rules.steals && " · Steals"}
            </p>
            {!entries.length && <p>Finish a game with these settings to post a score here.</p>}
            {entries.map((entry, index) => (
                <details key={entry.id}>
                    <summary>
                        {index + 1}. {entry.name} · {entry.wins} {entry.wins === 1 ? "win" : "wins"}
                        {" · "}{entry.points} pts · {entry.accuracy} accuracy
                    </summary>
                    <p>
                        {entry.games} games · Best streak {entry.bestStreak}
                        {entry.best && ` · Most correct in ${entry.best}`}
                        {Number.isFinite(entry.fastest) && ` · Fastest ${(entry.fastest / 1000).toFixed(1)}s`}
                    </p>
                    {[...entry.opponents.entries()].map(([id, record]) => (
                        <p key={id}>vs {record.name} · {record.wins} wins · {record.losses} losses</p>
                    ))}
                    <button onClick={() => clear(entry.id)}>Delete player</button>
                </details>
            ))}
            <div className="arc-actions">
                <button disabled={!sessions.length} onClick={() => exportResults(sessions)}>Export results</button>
                <button disabled={!sessions.length} onClick={() => clear()}>Reset scores</button>
            </div>
        </section>
    );
}
