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

const markets = {
    Global: "Global",
    NG: "Nigeria",
    US: "United States",
    GB: "United Kingdom",
    CA: "Canada",
    ZA: "South Africa",
    FR: "France",
    DE: "Germany",
};
const maxArtists = 6;
const currentYear = new Date().getFullYear();
const pastYear = currentYear - 1;

export function ObservatoryPage() {
    const [query, setQuery] = useState("");
    const [selected, setSelected] = useState<ObservatoryArtist[]>([]);
    const [filters, setFilters] = useState<ObservatoryFilters>({ view: "snapshot", releaseYear: "" });
    const [retry, setRetry] = useState(0);
    const term = query.trim();
    const chart = filters.view === "chart";
    const releaseYear = filters.view === "snapshot" ? filters.releaseYear : "";
    const search = useCallback((signal: AbortSignal) => findArtists(term, signal), [term]);
    const compare = useCallback(
        (signal: AbortSignal) => loadComparison(selected, filters, signal),
        [selected, filters],
    );
    const searchState = useObservatory(term.length >= 2 ? search : null, 250);
    const comparisonState = useObservatory(selected.length ? compare : null, 0, retry);
    const hits = searchState.status === "ready"
        ? searchState.data.filter((hit) => !selected.some((artist) => artist.id === hit.id))
        : [];

    function applyFilters(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        if (chart) {
            const start = String(data.get("start"));
            const end = String(data.get("end"));
            if (start > end) {
                const input = event.currentTarget.querySelector<HTMLInputElement>("[name=end]");
                input?.setCustomValidity("Choose a date on or after the start date.");
                input?.reportValidity();
                return;
            }
            setFilters({
                view: "chart", start, end,
                market: String(data.get("market")),
                frequency: String(data.get("frequency")),
            });
        } else {
            setFilters({ view: "snapshot", releaseYear: String(data.get("release_year")) });
        }
    }

    return (
        <div className="room-content observatory">
            <header className="room-heading">
                <h1>Observatory</h1>
                <a href="https://kworb.net/spotify/">Kworb · Spotify data ↗</a>
            </header>

            <div className="observatory-views" aria-label="Observatory view" role="group">
                <button type="button" aria-pressed={!chart} onClick={() => setFilters({
                    view: "snapshot", releaseYear: "",
                })}>Catalogue snapshot</button>
                <button type="button" aria-pressed={chart} onClick={() => setFilters({
                    view: "chart", market: "Global", frequency: "weekly",
                    start: `${pastYear}-01-01`, end: `${pastYear}-12-31`,
                })}>Chart history</button>
            </div>

            <section className="observatory-panel observatory-controls" aria-label="Comparison settings">
                <div>
                    <label htmlFor="observatory-search">Find artists</label>
                    <input
                        id="observatory-search"
                        type="search"
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Search artists on Kworb"
                        disabled={selected.length >= maxArtists}
                    />
                    {searchState.status === "loading" && <p role="status">Searching artists…</p>}
                    {searchState.status === "error" && <p role="alert">{searchState.message}</p>}
                    {searchState.status === "ready" && !hits.length && (
                        <p role="status">No additional matches in Kworb’s catalogue.</p>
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

                <form
                    className="observatory-filters"
                    key={filters.view}
                    onSubmit={applyFilters}
                    onInput={(event) => {
                        event.currentTarget.querySelector<HTMLInputElement>("[name=end]")
                            ?.setCustomValidity("");
                    }}
                >
                    {chart ? (
                        <>
                            <label>Chart from<input name="start" type="date" required defaultValue={filters.start} /></label>
                            <label>
                                Chart through
                                <input
                                    name="end"
                                    type="date"
                                    required
                                    defaultValue={filters.end}
                                />
                            </label>
                            <label>
                                Market
                                <select name="market" defaultValue={filters.market}>
                                    {Object.entries(markets).map(([id, name]) => (
                                        <option value={id} key={id}>{name}</option>
                                    ))}
                                </select>
                            </label>
                            <label>
                                Chart frequency
                                <select name="frequency" defaultValue={filters.frequency}>
                                    <option value="weekly">Weekly</option>
                                    <option value="daily">Daily</option>
                                </select>
                            </label>
                        </>
                    ) : (
                        <label>
                            Song release year
                            <select name="release_year" defaultValue={releaseYear}>
                                <option value="">All releases</option>
                                {Array.from({ length: currentYear - 2017 + 1 }, (_, index) => currentYear - index).map((year) => (
                                    <option value={year} key={year}>{year}</option>
                                ))}
                            </select>
                        </label>
                    )}
                    <button type="submit">Apply filters</button>
                </form>
            </section>

            <p className="observatory-coverage">
                {chart
                    ? "Up to three charted songs per artist, prioritizing published peak dates in your window. Streams are grouped by published chart date. Missing observations are unknown."
                    : "Current cumulative and daily figures published by Kworb. The release-year list covers lead-artist song matches only. Album years and historic catalogue totals are unavailable."}
            </p>
            {!selected.length && (
                <section className="observatory-panel">
                    <h2>Choose an artist to explore</h2>
                    <p>Add more artists to compare the same metric.</p>
                </section>
            )}
            {comparisonState.status === "loading" && <p role="status">Loading Kworb data…</p>}
            {comparisonState.status === "error" && (
                <div role="alert">
                    <p>{comparisonState.message}</p>
                    <button type="button" onClick={() => setRetry((current) => current + 1)}>Retry</button>
                </div>
            )}
            {comparisonState.status === "ready" && (
                <>
                    {chart && <ObservatoryTrend artists={comparisonState.data.artists} />}
                    <ObservatoryRankings
                        artists={comparisonState.data.artists}
                        chart={chart}
                        releaseYear={releaseYear}
                    />
                </>
            )}
        </div>
    );
}
