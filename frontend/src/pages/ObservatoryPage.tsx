import { useCallback, useEffect, useState, type FormEvent } from "react";

import {
    findArtists,
    loadComparison,
    loadSources,
    songLimits,
    type ObservatoryArtist,
    type ObservatoryFilters,
    type SongLimit,
} from "../api/observatory";
import { ObservatoryReleaseProgress } from "../components/ObservatoryReleaseProgress";
import { ObservatoryRankings } from "../components/ObservatoryRankings";
import { ObservatoryTrend } from "../components/ObservatoryTrend";
import { ObservatoryMetrics, ObservatoryVisuals } from "../components/ObservatoryVisuals";
import { useObservatory } from "../hooks/useObservatory";
import { useObservatorySongCredits } from "../hooks/useObservatorySongCredits";

import "./observatory.css";

const maxArtists = 6;
const currentYear = new Date().getFullYear();
const pastYear = currentYear - 1;
const defaultDates = { start: `${pastYear}-01-01`, end: `${pastYear}-12-31` };
const pollWhileIndexing = (response: { indexing?: boolean }) => response.indexing === true;
const releaseYears = Array.from(
    { length: currentYear - 2017 + 1 },
    (_, index) => currentYear - index,
);

export function ObservatoryPage() {
    const [query, setQuery] = useState("");
    const [selected, setSelected] = useState<ObservatoryArtist[]>([]);
    const [filters, setFilters] = useState<Exclude<ObservatoryFilters, { view: "chart" }>>({ view: "snapshot", releaseYear: "" });
    const [retry, setRetry] = useState(0);
    const [songLimit, setSongLimit] = useState<SongLimit>("10");
    const term = query.trim();
    const history = filters.view === "history";
    const releaseYear = filters.releaseYear;
    const sortByDaily = filters.view === "snapshot" && filters.sortBy === "daily";
    const search = useCallback((signal: AbortSignal) => findArtists(term, signal, history), [term, history]);
    const compare = useCallback(
        (signal: AbortSignal) => loadComparison(selected, filters, signal, songLimit),
        [selected, filters, songLimit],
    );
    const searchState = useObservatory(term.length >= 2 ? search : null, 250);
    const sourceState = useObservatory(loadSources);
    const comparisonState = useObservatory(selected.length ? compare : null, 0, retry, pollWhileIndexing);
    const results = comparisonState.status === "ready" ? comparisonState.data.artists : [];
    const activeSource = sourceState.status === "ready" ? sourceState.data[filters.view] : undefined;
    const source = comparisonState.status === "ready" ? comparisonState.data.source : activeSource;
    const fictional = source === "fictional";
    const examples = fictional && sourceState.status === "ready" ? sourceState.data.examples : [];
    const missing = comparisonState.status === "ready"
        ? selected.filter((item) => !results.some(({ artist }) => artist.id === item.id))
        : [];
    const releaseRetryAt = results.find(({ release_retry_at }) => !!release_retry_at)?.release_retry_at;
    useEffect(() => {
        if (!releaseRetryAt) return;
        const delay = Math.max(1_000, Date.parse(releaseRetryAt) - Date.now());
        const timer = window.setTimeout(() => setRetry((current) => current + 1), Math.min(delay, 2_147_483_647));
        return () => window.clearTimeout(timer);
    }, [releaseRetryAt]);
    const indexing = comparisonState.status === "ready" && comparisonState.data.indexing === true;
    const incompleteDates = results.some(({ undated_tracks }) => !!undated_tracks);
    const noReleaseMatches = !history && !!releaseYear && results.length > 0
        && results.every(({ songs }) => !songs.length);
    const songCredits = useObservatorySongCredits(results, !history || fictional);
    const hits = searchState.status === "ready"
        ? searchState.data.filter((hit) => !selected.some((artist) => artist.id === hit.id))
        : [];

    function applyFilters(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        if (history) {
            const start = String(data.get("start"));
            const end = String(data.get("end"));
            if (start > end) {
                const input = event.currentTarget.querySelector<HTMLInputElement>("[name=end]");
                input?.setCustomValidity("Choose a date on or after the start date.");
                input?.reportValidity();
                return;
            }
            setFilters({ view: "history", start, end, releaseYear: String(data.get("release_year")) });
        } else {
            setFilters({
                view: "snapshot",
                releaseYear: String(data.get("release_year")),
                sortBy: data.get("sort_by") === "daily" ? "daily" : "cumulative",
            });
        }
    }

    return (
        <div className="room-content observatory">
            <header className="room-heading">
                <h1>Observatory</h1>
                <div className="observatory-heading-tools">
                    {fictional && <span className="observatory-coverage">Fictional demo</span>}
                    {!history && source === "kworb" && (
                        <a className="observatory-spotify-source" href="https://kworb.net/spotify/">
                            <span className="observatory-spotify-mark">
                                <img src="/spotify-white.png" alt="Spotify" />
                            </span>
                            <span>Data via Kworb ↗</span>
                        </a>
                    )}
                    {!history && (
                        <ObservatoryReleaseProgress artists={results} indexing={indexing} fictional={fictional} />
                    )}
                </div>
            </header>

            <div className="observatory-views" aria-label="Observatory view" role="group">
                <button type="button" aria-pressed={!history} onClick={() => setFilters({
                    view: "snapshot", releaseYear: "",
                })}>Catalogue snapshot</button>
                <button type="button" aria-pressed={history} onClick={() => setFilters({
                    view: "history", ...defaultDates, releaseYear: "",
                })}>Imported stream history</button>
            </div>

            <div className="observatory-workspace">
                <aside className="observatory-panel observatory-controls" aria-label="Comparison settings">
                    <h2>Filters</h2>
                    <div>
                        <label htmlFor="observatory-search">Find artists</label>
                        <input
                            id="observatory-search"
                            type="search"
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder={history || fictional ? "Artist name" : "Name or link"}
                            maxLength={512}
                            disabled={selected.length >= maxArtists}
                        />
                        {searchState.status === "loading" && <p role="status">Searching artists…</p>}
                        {searchState.status === "error" && <p role="alert">{searchState.message}</p>}
                        {searchState.status === "ready" && !hits.length && (
                            <p role="status">
                                {searchState.data.length ? "Already selected."
                                    : fictional ? "No match in the fictional demo."
                                    : history ? "No match in the imported history."
                                    : "No matching Kworb catalogue. Try a Spotify artist link."}
                            </p>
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
                        key={`${filters.view}-${releaseYear}-${sortByDaily}`}
                        onSubmit={applyFilters}
                        onInput={(event) => {
                            event.currentTarget.querySelector<HTMLInputElement>("[name=end]")
                                ?.setCustomValidity("");
                        }}
                    >
                        {history && (
                            <>
                                <label>
                                    Streams from
                                    <input name="start" type="date" required defaultValue={filters.start} />
                                </label>
                                <label>
                                    Streams through
                                    <input
                                        name="end"
                                        type="date"
                                        required
                                        defaultValue={filters.end}
                                    />
                                </label>
                            </>
                        )}
                        <label>
                            Song release year
                            <select name="release_year" defaultValue={releaseYear}>
                                <option value="">All releases</option>
                                {releaseYears.map((year) => (
                                    <option value={year} key={year}>{year}</option>
                                ))}
                            </select>
                        </label>
                        {!history && (
                            <label>
                                Sort rankings by
                                <select name="sort_by" defaultValue={sortByDaily ? "daily" : "cumulative"}>
                                    <option value="cumulative">Cumulative streams</option>
                                    <option value="daily">Daily streams</option>
                                </select>
                            </label>
                        )}
                        <button type="submit">Apply filters</button>
                    </form>
                </aside>

                <div className="observatory-report">
                    {!!selected.length && (
                        <label className="observatory-song-limit">
                            Songs per artist
                            <select value={songLimit} onChange={(event) => {
                                const limit = songLimits.find((option) => option === event.target.value);
                                if (limit) setSongLimit(limit);
                            }}>
                                {songLimits.map((limit) => (
                                    <option key={limit} value={limit}>{limit === "all" ? "All" : limit}</option>
                                ))}
                            </select>
                        </label>
                    )}
                    {comparisonState.status === "ready" && <p className="observatory-coverage">
                        {fictional && history
                                ? `Fictional song streams for ${pastYear}. Monthly totals use the selected days. Gaps mark months without observations.`
                                : fictional
                                ? "Fictional catalogue snapshot. The release year selects songs by release date. Counts are cumulative at the snapshot date."
                                : history
                                ? "Dated song and album stream counts from your local export. Song totals and album rankings use separate records."
                                : results.some(({ release_cross_editions }) => release_cross_editions)
                                    ? "Kworb stream counts. Release dates use the earliest match Spotify returns for the recording."
                                    : "Kworb stream counts. Connect Spotify in the Listening Room to check earlier editions by recording ID."}
                    </p>}
                    {!selected.length && (
                        <section className="observatory-panel observatory-report-placeholder">
                            <h2>Choose an artist to explore</h2>
                            <p>
                                {fictional ? "Explore six fictional artists without connecting an account."
                                    : history ? "Search the artists in your local stream export."
                                    : "Search by artist name or paste a Spotify artist link to check Kworb coverage."}
                            </p>
                            <div className="observatory-start">
                                {examples.length >= 2 && (
                                    <button type="button" onClick={() => {
                                        setSelected(examples.slice(0, 2));
                                        setQuery("");
                                    }}>
                                        Compare {examples[0].name} and {examples[1].name}
                                    </button>
                                )}
                                <button type="button" onClick={() => document.getElementById("observatory-search")?.focus()}>
                                    Find an artist
                                </button>
                            </div>
                        </section>
                    )}
                    {comparisonState.status === "loading" && (
                        <div className="observatory-loading" role="status">
                            <div className="observatory-load-context">
                                <strong>{selected.map(({ name }) => name).join(" · ")}</strong>
                                <p>Loading {history ? "stream history" : "catalogue"}…</p>
                            </div>
                            <div className="observatory-kpis" aria-hidden="true">
                                {[history ? "Imported streams" : "Cumulative streams", "Songs", "Albums"].map((label) => (
                                    <div key={label} className="observatory-panel observatory-skeleton-card">
                                        <h2>{label}</h2>
                                        <span />
                                    </div>
                                ))}
                            </div>
                            <div className="observatory-panel observatory-skeleton-chart" aria-hidden="true">
                                <h2>{history ? "Monthly trend" : "Catalogue rankings"}</h2>
                                <span /><span /><span />
                            </div>
                        </div>
                    )}
                    {comparisonState.status === "error" && (
                        <div role="alert">
                            <p>{comparisonState.message}</p>
                            <button type="button" onClick={() => setRetry((current) => current + 1)}>Retry</button>
                        </div>
                    )}
                    {missing.length > 0 && (
                        <p role="status" className="observatory-panel">
                            {missing.map(({ name }) => name).join(", ")} · No match in this
                            {fictional ? " demo" : history ? " export" : " catalogue"}.
                            {" "}Search this view to add a match.
                        </p>
                    )}
                    {noReleaseMatches && indexing && (
                        <section className="observatory-panel observatory-report-placeholder" role="status">
                            <h2>Checking {releaseYear} releases</h2>
                            <p>Verified matches will appear here. Open Release coverage to follow each artist.</p>
                        </section>
                    )}
                    {comparisonState.status === "ready" && noReleaseMatches && !indexing && (
                        <section className="observatory-panel observatory-report-placeholder">
                            <h2>
                                {incompleteDates
                                    ? `Release coverage is incomplete for ${releaseYear}`
                                    : `No verified release matches for ${releaseYear}`}
                            </h2>
                            <p>
                                Tracks without verified dates are excluded from the year filter.
                            </p>
                            {results.filter(({ undated_tracks }) => !!undated_tracks).map(({ artist, undated_tracks }) => (
                                <p key={artist.id}>
                                    {artist.name} · {undated_tracks} {undated_tracks === 1 ? "track" : "tracks"} without a verified date
                                </p>
                            ))}
                            <button type="button" onClick={() => setFilters({
                                view: "snapshot", releaseYear: "", sortBy: sortByDaily ? "daily" : "cumulative",
                            })}>
                                Show all releases
                            </button>
                        </section>
                    )}
                    {results.length > 0 && !noReleaseMatches && (
                        <>
                            {results.length === 1 && <h2 className="observatory-report-artist">{results[0].artist.name}</h2>}
                            <ObservatoryMetrics artists={results} chart={false} history={history} />
                            {(history || fictional) && (
                                <ObservatoryTrend artists={results} chart={false} fictional={fictional} />
                            )}
                            <ObservatoryRankings
                                artists={results}
                                chart={false}
                                history={history}
                                fictional={fictional}
                                releaseYear={releaseYear}
                                credits={songCredits}
                                sortByDaily={sortByDaily}
                            />
                            {!history && !releaseYear && (
                                <ObservatoryVisuals
                                    artists={results} chart={false} credits={songCredits} sortByDaily={sortByDaily}
                                />
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
