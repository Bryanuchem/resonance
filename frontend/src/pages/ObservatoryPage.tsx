import { useCallback, useState, type FormEvent } from "react";

import {
    findArtists,
    loadComparison,
    type ObservatoryArtist,
    type ObservatoryFilters,
} from "../api/observatory";
import { ObservatoryRankings } from "../components/ObservatoryRankings";
import { ObservatoryTrend } from "../components/ObservatoryTrend";
import { useObservatory } from "../hooks/useObservatory";

import "./observatory.css";

const initialFilters = { start: "", end: "", releaseYear: "" };
const maxArtists = 12;

export function ObservatoryPage() {
    const [query, setQuery] = useState("");
    const [selected, setSelected] = useState<ObservatoryArtist[]>([]);
    const [draft, setDraft] = useState<ObservatoryFilters>(initialFilters);
    const [filters, setFilters] = useState<ObservatoryFilters>(initialFilters);
    const term = query.trim();

    const search = useCallback((signal: AbortSignal) => findArtists(term, signal), [term]);
    const compare = useCallback(
        (signal: AbortSignal) => loadComparison(selected, filters, signal),
        [selected, filters],
    );
    const searchState = useObservatory(term.length >= 2 ? search : null, 250);
    const comparisonState = useObservatory(compare);
    const comparison = comparisonState.status === "ready" ? comparisonState.data : null;
    const hits = searchState.status === "ready"
        ? searchState.data.filter((hit) => !selected.some((artist) => artist.id === hit.id))
        : [];

    function applyFilters(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setFilters({ ...draft });
    }

    return (
        <div className="room-content observatory">
            <header className="room-heading">
                <h1>Observatory</h1>
                <a href="https://listenbrainz.org/download/">ListenBrainz community data ↗</a>
            </header>

            <section className="observatory-panel observatory-controls" aria-label="Comparison settings">
                <div>
                    <label htmlFor="observatory-search">Find artists</label>
                    <input
                        id="observatory-search"
                        type="search"
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Search the indexed catalogue"
                        disabled={selected.length >= maxArtists}
                    />
                    {searchState.status === "loading" && <p role="status">Searching artists…</p>}
                    {searchState.status === "error" && <p role="alert">{searchState.message}</p>}
                    {searchState.status === "ready" && !hits.length && (
                        <p role="status">No additional matches in the indexed catalogue.</p>
                    )}
                    {!!hits.length && (
                        <ul className="observatory-results" aria-label="Artist results">
                            {hits.map((artist) => (
                                <li key={artist.id}>
                                    <button type="button" onClick={() => {
                                        setSelected((current) => [...current, artist]);
                                        setQuery("");
                                    }}>
                                        <span>{artist.name}</span><span aria-hidden="true">+</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                    {!!selected.length && (
                        <ul className="observatory-selection" aria-label="Selected artists">
                            {selected.map((artist) => (
                                <li key={artist.id}>
                                    <button
                                        type="button"
                                        aria-label={`Remove ${artist.name}`}
                                        onClick={() => setSelected(
                                            (current) => current.filter((item) => item.id !== artist.id),
                                        )}
                                    >
                                        {artist.name} <span aria-hidden="true">×</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                    {selected.length >= maxArtists && <p>Remove an artist to add another.</p>}
                </div>

                <form className="observatory-filters" onSubmit={applyFilters}>
                    <label>
                        Listening from
                        <input
                            type="date"
                            value={draft.start}
                            max={draft.end || undefined}
                            onChange={(event) => setDraft({ ...draft, start: event.target.value })}
                        />
                    </label>
                    <label>
                        Listening through
                        <input
                            type="date"
                            value={draft.end}
                            min={draft.start || undefined}
                            onChange={(event) => setDraft({ ...draft, end: event.target.value })}
                        />
                    </label>
                    <label>
                        First release year
                        <input
                            type="number"
                            min="1"
                            max="9999"
                            placeholder="Any year"
                            value={draft.releaseYear}
                            onChange={(event) => setDraft({ ...draft, releaseYear: event.target.value })}
                        />
                    </label>
                    <button type="submit">Apply filters</button>
                </form>
            </section>

            {comparisonState.status === "loading" && <p role="status">Loading community data…</p>}
            {comparisonState.status === "error" && <p role="alert">{comparisonState.message}</p>}
            {comparison && (
                <>
                    {comparison.coverage_start ? (
                        <p className="observatory-coverage">
                            Indexed listens from {comparison.coverage_start} through {comparison.coverage_end} (UTC).
                            {" "}Counts reflect the loaded ListenBrainz dataset.
                        </p>
                    ) : (
                        <section className="observatory-panel">
                            <h2>Load a ListenBrainz dataset</h2>
                            <p>Build the local index with <code>scripts/build_observatory_dataset.py</code>.</p>
                        </section>
                    )}
                    {comparison.coverage_start && !selected.length && (
                        <section className="observatory-panel">
                            <h2>Choose an artist to explore</h2>
                            <p>Add more artists to compare monthly counts and top releases.</p>
                        </section>
                    )}
                    {!!comparison.artists.length && (
                        <>
                            <ObservatoryTrend artists={comparison.artists} />
                            <ObservatoryRankings artists={comparison.artists} />
                            <p className="observatory-coverage">
                                The release-year filter uses recording dates for trends and songs,
                                and album dates for album rankings. Shared songs count once per credited artist.
                            </p>
                        </>
                    )}
                    {selected.length > 0 && comparison.coverage_start && !comparison.artists.length && (
                        <p>No selected artists are present in this index.</p>
                    )}
                </>
            )}
        </div>
    );
}
