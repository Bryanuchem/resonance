import { useCallback, useState, type FormEvent } from "react";

import {
    findArtists,
    loadComparison,
    type ObservatoryArtist,
    type ObservatoryFilters,
} from "../api/observatory";
import { ObservatoryRankings } from "../components/ObservatoryRankings";
import { ObservatoryTrend } from "../components/ObservatoryTrend";
import { ObservatoryMetrics, ObservatoryVisuals, ObservatoryYearRankings } from "../components/ObservatoryVisuals";
import { useObservatory } from "../hooks/useObservatory";
import { useObservatorySongCredits } from "../hooks/useObservatorySongCredits";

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
const defaultDates = { start: `${pastYear}-01-01`, end: `${pastYear}-12-31` };
const polling = (response: { indexing?: boolean }) => response.indexing === true;
const releaseYears = Array.from(
    { length: currentYear - 2017 + 1 },
    (_, index) => currentYear - index,
);

export function ObservatoryPage() {
    const [query, setQuery] = useState("");
    const [selected, setSelected] = useState<ObservatoryArtist[]>([]);
    const [filters, setFilters] = useState<ObservatoryFilters>({ view: "snapshot", releaseYear: "" });
    const [retry, setRetry] = useState(0);
    const term = query.trim();
    const chart = filters.view === "chart";
    const history = filters.view === "history";
    const dated = filters.view !== "snapshot";
    const releaseYear = chart ? "" : filters.releaseYear;
    const search = useCallback((signal: AbortSignal) => findArtists(term, signal), [term]);
    const compare = useCallback(
        (signal: AbortSignal) => loadComparison(selected, filters, signal),
        [selected, filters],
    );
    const searchState = useObservatory(term.length >= 2 ? search : null, 250);
    const comparisonState = useObservatory(selected.length ? compare : null, 0, retry, polling);
    const results = comparisonState.status === "ready" ? comparisonState.data.artists : [];
    const indexing = comparisonState.status === "ready" && comparisonState.data.indexing === true;
    const withoutChartData = results.filter((result) => result.streams === null);
    const emptyChart = chart && !indexing && results.length > 0 && withoutChartData.length === results.length;
    const songCredits = useObservatorySongCredits(results, !history && !indexing);
    const hits = searchState.status === "ready"
        ? searchState.data.filter((hit) => !selected.some((artist) => artist.id === hit.id))
        : [];

    function applyFilters(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        if (dated) {
            const start = String(data.get("start"));
            const end = String(data.get("end"));
            if (start > end) {
                const input = event.currentTarget.querySelector<HTMLInputElement>("[name=end]");
                input?.setCustomValidity("Choose a date on or after the start date.");
                input?.reportValidity();
                return;
            }
            setFilters(chart ? {
                view: "chart", start, end,
                market: String(data.get("market")),
                frequency: String(data.get("frequency")),
            } : { view: "history", start, end, releaseYear: String(data.get("release_year")) });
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
                <button type="button" aria-pressed={!dated} onClick={() => setFilters({
                    view: "snapshot", releaseYear: "",
                })}>Catalogue snapshot</button>
                <button type="button" aria-pressed={chart} onClick={() => setFilters({
                    view: "chart", market: "Global", frequency: "weekly",
                    ...defaultDates,
                })}>Chart history</button>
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
                        {dated && (
                            <>
                                <label>
                                    Chart from
                                    <input name="start" type="date" required defaultValue={filters.start} />
                                </label>
                                <label>
                                    Chart through
                                    <input
                                        name="end"
                                        type="date"
                                        required
                                        defaultValue={filters.end}
                                    />
                                </label>
                                {chart && (
                                    <>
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
                                )}
                            </>
                        )}
                        {!chart && (
                            <label>
                                Song release year
                                <select name="release_year" defaultValue={releaseYear}>
                                    <option value="">All releases</option>
                                    {releaseYears.map((year) => (
                                        <option value={year} key={year}>{year}</option>
                                    ))}
                                </select>
                            </label>
                        )}
                        <button type="submit">Apply filters</button>
                    </form>
                </aside>

                <div className="observatory-report">
                    {chart && selected.length > 0 && (
                        <p className="observatory-scope">
                            {markets[filters.market as keyof typeof markets]} · {filters.frequency} ·{" "}
                            {filters.start} through {filters.end}
                        </p>
                    )}
                    {chart && selected.length > 0 && (
                        <aside className="observatory-chart-method" aria-label="Chart data coverage">
                            <details>
                                <summary>Spotify Top 200 chart streams only</summary>
                                <p>
                                    Counts cover published chart dates while songs were in the selected market’s Top 200.
                                    Spotify filters chart-eligible streams. Off-chart streams are unknown here.
                                </p>
                                <a href="https://support.spotify.com/artists/article/understanding-spotify-charts/">
                                    Spotify chart methodology ↗
                                </a>
                            </details>
                        </aside>
                    )}
                    {!chart && comparisonState.status === "ready" && <p className="observatory-coverage">
                        {history
                                ? "Dated song and album stream counts from your local export. Song totals and album rankings use separate records."
                                : "Cumulative and daily figures from Kworb snapshots. Release-year filtering covers matched lead-artist songs."}
                    </p>}
                    {!selected.length && (
                        <section className="observatory-panel observatory-report-placeholder">
                            <h2>Choose an artist to explore</h2>
                            <p>Use the artist search to build a report for one or more artists.</p>
                            <button type="button" onClick={() => document.getElementById("observatory-search")?.focus()}>
                                Find an artist
                            </button>
                        </section>
                    )}
                    {comparisonState.status === "loading" && (
                        <div className="observatory-loading" role="status">
                            <div className="observatory-load-context">
                                <strong>{selected.map(({ name }) => name).join(" · ")}</strong>
                                <p>Loading {history ? "stream history" : "Kworb data"}…</p>
                            </div>
                            <div className="observatory-kpis" aria-hidden="true">
                                {[chart ? "Chart streams" : "Streams", "Songs", "Lead streams", "Featured streams"].map((label) => (
                                    <div key={label} className="observatory-panel observatory-skeleton-card">
                                        <h2>{label}</h2>
                                        <span />
                                    </div>
                                ))}
                            </div>
                            <div className="observatory-panel observatory-skeleton-chart" aria-hidden="true">
                                <h2>{dated ? "Monthly trend" : "Catalogue rankings"}</h2>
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
                    {comparisonState.status === "ready" && (
                        <>
                            {results.length === 1 && <h2 className="observatory-report-artist">{results[0].artist.name}</h2>}
                            {!emptyChart && <ObservatoryMetrics artists={results} chart={chart} />}
                            {chart && !emptyChart && (
                                <div className="observatory-index-status" aria-label="Chart coverage">
                                    {comparisonState.data.artists.map((result) => (
                                        <p key={result.artist.id}>
                                            {results.length > 1 && <strong>{result.artist.name} · </strong>}
                                            {result.chart_indexed ?? 0} / {result.chart_tracks ?? 0} Kworb track pages checked
                                            {result.observed_chart_dates != null && (
                                                <> · {result.observed_chart_dates} {filters.frequency === "weekly" ? "weeks" : "days"} with data</>
                                            )}
                                        </p>
                                    ))}
                                </div>
                            )}
                            {chart && !indexing && !emptyChart && withoutChartData.length > 0 && (
                                <p className="observatory-coverage">
                                    No {markets[filters.market as keyof typeof markets]} {filters.frequency} chart
                                    observations in this period for{" "}
                                    {withoutChartData.map(({ artist }) => artist.name).join(", ")}.
                                </p>
                            )}
                            {comparisonState.data.indexing ? (
                                <p className="observatory-panel" role="status">
                                    Indexing Kworb track histories. First-time indexing can take several minutes.
                                    Rankings appear when the current indexing pass finishes.
                                </p>
                            ) : emptyChart ? (
                                <section className="observatory-panel observatory-report-placeholder">
                                    <h2>No Top 200 chart counts in this selection</h2>
                                    <p>
                                        Kworb returned no stream counts for {results.map(({ artist }) => artist.name).join(", ")}
                                        {" "}on the {markets[filters.market as keyof typeof markets]} {filters.frequency} chart
                                        during these dates.
                                    </p>
                                    {results.some(({ chart_failed }) => !!chart_failed) && (
                                        <p>Some source pages could not be checked.</p>
                                    )}
                                    <button type="button" onClick={() =>
                                        document.querySelector<HTMLSelectElement>(".observatory-filters select[name=market]")?.focus()
                                    }>
                                        Change market
                                    </button>
                                </section>
                            ) : (
                                <>
                                    {dated && <ObservatoryTrend artists={comparisonState.data.artists} chart={chart} />}
                                    <ObservatoryRankings
                                        artists={results}
                                        chart={chart}
                                        history={history}
                                        releaseYear={releaseYear}
                                        credits={songCredits}
                                    />
                                    {(chart || (!dated && !releaseYear)) && (
                                        <ObservatoryVisuals artists={results} chart={chart} credits={songCredits} />
                                    )}
                                    {chart && <ObservatoryYearRankings artists={results} credits={songCredits} />}
                                </>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
