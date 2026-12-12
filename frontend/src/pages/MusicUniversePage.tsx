import { useRef, useState } from "react";

import { getDiscography, searchArtists, type Artist, type Discography } from "../api/musicUniverse";
import { UniverseConnections } from "../components/UniverseConnections";
import { UniverseDiscography } from "../components/UniverseDiscography";
import { demoDiscography } from "../utils/universeDemo";
import "./musicUniverse.css";

export function MusicUniversePage() {
    const [query, setQuery] = useState("");
    const [results, setResults] = useState<Artist[]>();
    const [data, setData] = useState<Discography>(() => demoDiscography());
    const [trail, setTrail] = useState<Discography[]>([]);
    const [busy, setBusy] = useState("");
    const [error, setError] = useState("");
    const heading = useRef<HTMLHeadingElement>(null);
    const demo = data.artist.id.startsWith("demo-");

    async function run(message: string, action: () => Promise<void>) {
        setBusy(message);
        setError("");
        try {
            await action();
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : "Unable to reach MusicBrainz.");
        } finally {
            setBusy("");
        }
    }

    function show(entry: Discography, history: Discography[]) {
        setTrail(history);
        setData(entry);
        setError("");
        setResults(undefined);
        setQuery("");
        requestAnimationFrame(() => heading.current?.focus());
    }

    function explore(artist: Artist) {
        if (artist.id === data.artist.id) {
            show(data, trail);
            return;
        }
        void run(`Finding connections for ${artist.name}…`, async () => {
            const next = artist.id.startsWith("demo-")
                ? demoDiscography(artist)
                : await getDiscography(artist.id);
            show(next, [...trail.slice(-9), data]);
        });
    }

    function loadMore() {
        void run("Loading more release groups…", async () => {
            const page = await getDiscography(data.artist.id, data.groups.length);
            setData({ ...page, groups: [...data.groups, ...page.groups] });
        });
    }

    return (
        <div className="room-content universe">
            <header className="room-heading">
                <h1>Music Universe</h1>
                <a href="https://musicbrainz.org/">MusicBrainz ↗</a>
            </header>
            <form
                className="universe-row"
                role="search"
                onSubmit={(event) => {
                    event.preventDefault();
                    setResults(undefined);
                    void run("Searching MusicBrainz…", async () => {
                        setResults(await searchArtists(query.trim()));
                    });
                }}
            >
                <input
                    type="search"
                    aria-label="Search MusicBrainz for an artist"
                    placeholder="Find an artist on MusicBrainz"
                    value={query}
                    disabled={!!busy}
                    maxLength={100}
                    onChange={(event) => {
                        setQuery(event.target.value);
                        setResults(undefined);
                        setError("");
                    }}
                />
                <button className="universe-submit" disabled={!!busy || !query.trim()}>Search</button>
                <button type="button" disabled={!!busy} onClick={() => show(demoDiscography(), [])}>
                    Open demo
                </button>
            </form>
            {busy && <p className="universe-message" role="status">{busy}</p>}
            {error && <p className="universe-message" role="alert">{error}</p>}
            <div inert={!!busy}>
                {results && (
                    <section className="universe-results">
                        <div className="universe-row">
                            <h3>{results.length ? "Choose an artist" : "No matching artists"}</h3>
                            <button onClick={() => setResults(undefined)}>Close</button>
                        </div>
                        {results.map((artist) => (
                            <button key={artist.id} onClick={() => explore(artist)}>
                                <b>{artist.name}</b>
                                <small>{artist.description} · ID {artist.id.slice(0, 8)}</small>
                            </button>
                        ))}
                    </section>
                )}
                <div className="universe-row universe-focus">
                    {trail.length > 0 && (
                        <button onClick={() => show(trail[trail.length - 1], trail.slice(0, -1))}>
                            ← Back
                        </button>
                    )}
                    <h2 tabIndex={-1} ref={heading}>{data.artist.name}</h2>
                    {demo ? <span>Fictional demo</span> : (
                        <a href={`https://musicbrainz.org/artist/${data.artist.id}`}>Artist on MusicBrainz ↗</a>
                    )}
                </div>
                {data.artist.description && <p>{data.artist.description}</p>}
                <UniverseConnections key={data.artist.id} data={data} explore={explore} />
                <UniverseDiscography key={`groups-${data.artist.id}`} data={data} explore={explore} loadMore={loadMore} />
            </div>
        </div>
    );
}
