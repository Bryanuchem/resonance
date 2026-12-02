import type { ArtistPerformance, RankedStream } from "../api/observatory";

const numbers = new Intl.NumberFormat();

function Ranking({ title, entries, chart }: { title: string; entries: RankedStream[]; chart: boolean }) {
    return (
        <div>
            <h4>{title}</h4>
            {entries.length ? (
                <ol>
                    {entries.map((entry) => (
                        <li key={entry.id}>
                            <span>{entry.title}</span>
                            <strong>{numbers.format(entry.streams)}</strong>
                            {!chart && entry.daily !== null && (
                                <small> · {numbers.format(entry.daily)} daily</small>
                            )}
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
    releaseYear,
}: {
    artists: ArtistPerformance[];
    chart: boolean;
    releaseYear: string;
}) {
    return (
        <section className="observatory-leaders" aria-labelledby="leaders-heading">
            <h2 id="leaders-heading">{chart ? "Charted songs in this sample" : "Catalogue rankings"}</h2>
            <div className="observatory-leader-grid">
                {artists.map((result) => (
                    <article className="observatory-panel" key={result.artist.id}>
                        <div className="observatory-artist-heading">
                            <h3>{result.artist.name}</h3>
                            <a
                                href={`https://kworb.net/spotify/artist/${result.artist.id}${chart ? "" : "_songs"}.html`}
                            >Source ↗</a>
                            {result.streams !== null && (
                                <span>
                                    {numbers.format(result.streams)}
                                    {chart ? " observed chart streams" : " cumulative streams"}
                                </span>
                            )}
                        </div>
                        {result.daily !== null && <p>{numbers.format(result.daily)} daily streams</p>}
                        {result.songs_as_of && <p>Songs snapshot · {result.songs_as_of}</p>}
                        <Ranking
                            title={releaseYear ? `Songs found in Kworb’s ${releaseYear} release list` : "Songs"}
                            entries={result.songs}
                            chart={chart}
                        />
                        {chart ? (
                            <p>Sample: {result.chart_sample.join(" · ") || "No chart tracks for this market."}</p>
                        ) : !releaseYear && (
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
