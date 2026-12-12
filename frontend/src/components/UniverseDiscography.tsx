import { useState } from "react";

import { getEditions, type Artist, type Discography, type Editions, type ReleaseGroup } from "../api/musicUniverse";
import { demoEditions } from "../utils/universeDemo";
import { UniverseRecordingCredits } from "./UniverseRecordingCredits";

type Props = {
    data: Discography;
    explore: (artist: Artist) => void;
    loadMore: () => void;
};

function Credits({ artists, explore }: Pick<Props, "explore"> & { artists: Artist[] }) {
    return (
        <div className="universe-credits">
            {artists.map((artist, index) => (
                <button key={index} onClick={() => explore(artist)}>{artist.name}</button>
            ))}
        </div>
    );
}

function EditionList({ group, explore }: Pick<Props, "explore"> & { group: ReleaseGroup }) {
    const [editions, setEditions] = useState<Editions>();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const demo = group.id.startsWith("demo-");

    async function load() {
        setBusy(true);
        setError("");
        try {
            const previous = editions?.releases ?? [];
            const page = demo ? demoEditions(group) : await getEditions(group.id, previous.length);
            setEditions({ total: page.total, releases: [...previous, ...page.releases] });
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : "Could not load editions.");
        } finally {
            setBusy(false);
        }
    }

    return (
        <details onToggle={(event) => {
            if (event.currentTarget.open && !editions && !busy) void load();
        }}>
            <summary>{group.title} <small>· {group.kind}</small></summary>
            <Credits artists={group.artists} explore={explore} />
            {!demo && <a href={`https://musicbrainz.org/release-group/${group.id}`}>Release group ↗</a>}
            {editions?.total === 0 && <p>No editions listed.</p>}
            {editions?.releases.map((release) => (
                <section className="universe-edition" key={release.id}>
                    <b>{release.title}</b>
                    <p>{[release.date, release.country, ...release.labels].filter(Boolean).join(" · ")}</p>
                    {!demo && <a href={`https://musicbrainz.org/release/${release.id}`}>Edition ↗</a>}
                    <ol>
                        {release.recordings.map((track, index) => (
                            <li key={index}>
                                {demo ? track.title : (
                                    <a href={`https://musicbrainz.org/recording/${track.id}`}>{track.title} ↗</a>
                                )}
                                <Credits artists={track.artists} explore={explore} />
                                <UniverseRecordingCredits id={track.id} title={track.title} explore={explore} />
                            </li>
                        ))}
                    </ol>
                </section>
            ))}
            {busy && <p role="status">Loading editions…</p>}
            {error && <p role="alert">{error}</p>}
            {!busy && (error || (editions && editions.total > editions.releases.length)) && (
                <button onClick={load}>{error ? "Retry" : "Load more editions"}</button>
            )}
        </details>
    );
}

export function UniverseDiscography({ data, explore, loadMore }: Props) {
    const [kind, setKind] = useState("");
    const [query, setQuery] = useState("");
    const kinds = new Set(data.groups.map((group) => group.kind));
    const filtered = data.groups
        .filter((group) => !kind || group.kind === kind)
        .filter((group) => group.title.toLowerCase().includes(query.trim().toLowerCase()))
        .sort((a, b) => b.date.localeCompare(a.date));

    return (
        <section className="universe-catalogue">
            <div className="universe-row">
                <h3>Discography</h3>
                <input
                    type="search"
                    aria-label="Filter release groups by title"
                    placeholder="Filter by title"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                />
                <select aria-label="Release type" value={kind} onChange={(event) => setKind(event.target.value)}>
                    <option value="">All types</option>
                    {[...kinds].map((type) => <option key={type}>{type}</option>)}
                </select>
            </div>
            <p>
                {data.groups.length} of {data.total} release groups loaded.
                {" "}Open a title for editions and recordings.
            </p>
            {!filtered.length && <p>No matching releases in the loaded groups.</p>}
            {filtered.map((group) => (
                <article key={group.id}>
                    <span>{group.date.slice(0, 4) || "—"}</span>
                    <EditionList group={group} explore={explore} />
                </article>
            ))}
            {data.groups.length < data.total && <button onClick={loadMore}>Load more release groups</button>}
        </section>
    );
}
