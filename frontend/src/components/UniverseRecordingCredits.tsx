import { useState } from "react";

import {
    getRecordingCredits,
    type Artist,
    type CreditSource,
    type RecordingCredits,
} from "../api/musicUniverse";
import { demoCredits } from "../utils/universeDemo";

type Explore = (artist: Artist) => void;

function RoleList({ source, kind, explore }: {
    source: CreditSource;
    kind: "recording" | "work";
    explore: Explore;
}) {
    const roles = new Map<string, Map<string, Artist>>();
    for (const { artist, label } of source.credits) {
        if (!roles.has(label)) roles.set(label, new Map());
        roles.get(label)!.set(artist.id, artist);
    }

    return (
        <section>
            <b>{kind === "recording" ? "Recording" : "Work"} · {source.title}</b>
            {source.id.startsWith("demo-") ? <small>Fictional credits</small> : (
                <a href={`https://musicbrainz.org/${kind}/${source.id}`}>MusicBrainz ↗</a>
            )}
            {!roles.size && <p>No artist roles listed.</p>}
            <dl>
                {[...roles].map(([role, artists]) => (
                    <div key={role}>
                        <dt>{role}</dt>
                        <dd className="universe-credits">
                            {[...artists.values()].map((artist) => (
                                <button key={artist.id} onClick={() => explore(artist)}>{artist.name}</button>
                            ))}
                        </dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}

export function UniverseRecordingCredits({ id, title, explore }: {
    id: string;
    title: string;
    explore: Explore;
}) {
    const [credits, setCredits] = useState<RecordingCredits>();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    async function load() {
        setBusy(true);
        setError("");
        try {
            setCredits(id.startsWith("demo-") ? demoCredits(id, title) : await getRecordingCredits(id));
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : "Unable to load credits.");
        } finally {
            setBusy(false);
        }
    }

    return (
        <details
            className="universe-roles"
            onToggle={(event) => {
                if (event.currentTarget.open && !credits && !busy) void load();
            }}
        >
            <summary aria-label={`Credits for ${title}`}>Recording &amp; work credits</summary>
            {busy && <p role="status">Loading credits…</p>}
            {error && <p role="alert">{error} <button onClick={load}>Retry</button></p>}
            {credits && (
                <>
                    <RoleList source={credits.recording} kind="recording" explore={explore} />
                    {credits.works.map((work) => (
                        <RoleList key={work.id} source={work} kind="work" explore={explore} />
                    ))}
                </>
            )}
        </details>
    );
}
