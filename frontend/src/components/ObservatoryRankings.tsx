import type { ArtistPerformance, RankedStream } from "../api/observatory";

const numbers = new Intl.NumberFormat();

function Ranking({ title, entries, chart }: { title: string; entries: RankedStream[]; chart: boolean }) {
    return (
        <div>
            <h4>{title}</h4>
            {entries.length ? (
                <ol className="observatory-ranking">
                    {entries.map((entry) => (
                        <li key={entry.id}>
                            <div className="observatory-rank-label">
                                <span>{entry.title}</span>
                                <strong>{numbers.format(entry.streams)}</strong>
                            </div>
                            <div className="observatory-bar" aria-hidden="true">
                                <span style={{ width: `${entry.streams / Math.max(entries[0].streams, 1) * 100}%` }} />
                            </div>
                            {!chart && entry.daily !== null && <small>{numbers.format(entry.daily)} daily</small>}
                        </li>
                    ))}
                </ol>
            ) : <p>{chart ? "No chart observations in this period." : "No matches in the source table."}</p>}
        </div>
    );
}

export function ObservatoryRankings({
    artists,
    chart,
    history = false,
    releaseYear,
}: {
    artists: ArtistPerformance[];
    chart: boolean;
    history?: boolean;
    releaseYear: string;
}) {
    return (
        <section className="observatory-leaders" aria-labelledby="leaders-heading">
            <h2 id="leaders-heading">{chart || history ? "Top performers in the selected period" : "Catalogue rankings"}</h2>
            <div className="observatory-leader-grid">
                {artists.map((result) => (
                    <article className="observatory-panel" key={result.artist.id}>
                        <div className="observatory-artist-heading">
                            <h3>{result.artist.name}</h3>
                            {!history && <a
                                href={`https://kworb.net/spotify/artist/${result.artist.id}${chart ? "" : "_songs"}.html`}
                            >Source ↗</a>}
                        </div>
                        {result.daily !== null && <p>{numbers.format(result.daily)} daily streams</p>}
                        {result.songs_as_of && <p>Songs snapshot · {result.songs_as_of}</p>}
                        <Ranking
                            title={releaseYear && !history ? `Songs found in Kworb’s ${releaseYear} release list` : "Songs"}
                            entries={result.songs}
                            chart={chart}
                        />
                        {chart ? (
                            !!result.chart_failed && <p role="status">
                                Partial coverage. {result.chart_failed} track histories were unavailable.
                            </p>
                        ) : (history || !releaseYear) && (
                            <>
                                {result.albums_as_of && <p>Albums snapshot · {result.albums_as_of}</p>}
                                <Ranking title="Albums" entries={result.albums} chart={false} />
                            </>
                        )}
                    </article>
                ))}
            </div>
        </section>
    );
}
