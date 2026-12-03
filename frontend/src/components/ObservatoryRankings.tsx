import type { ArtistPerformance, RankedStream } from "../api/observatory";
import { ObservatorySong, type SongCredits } from "./ObservatorySong";

const numbers = new Intl.NumberFormat();

function Ranking({ title, entries, chart, credits, emptyMessage }: {
    title: string;
    entries: RankedStream[];
    chart: boolean;
    credits?: SongCredits;
    emptyMessage?: string;
}) {
    return (
        <div>
            <h4>{title}</h4>
            {entries.length ? (
                <ol className="observatory-ranking">
                    {entries.map((entry) => (
                        <li key={entry.id}>
                            <div className="observatory-rank-label">
                                {credits ? <ObservatorySong song={entry} credits={credits} /> : <span>{entry.title}</span>}
                                <strong>{numbers.format(entry.streams)}</strong>
                            </div>
                            <div className="observatory-bar" aria-hidden="true">
                                <span style={{ width: `${entry.streams / Math.max(entries[0].streams, 1) * 100}%` }} />
                            </div>
                            {!chart && entry.daily !== null && <small>{numbers.format(entry.daily)} daily</small>}
                            {entry.release_date && <small> · Spotify release {entry.release_date}</small>}
                        </li>
                    ))}
                </ol>
            ) : <p>{emptyMessage ?? (chart ? "No chart observations in this period." : "No matches in the source table.")}</p>}
        </div>
    );
}

export function ObservatoryRankings({
    artists,
    chart,
    history = false,
    releaseYear,
    credits,
}: {
    artists: ArtistPerformance[];
    chart: boolean;
    history?: boolean;
    releaseYear: string;
    credits: SongCredits;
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
                        {!!result.undated_tracks && !result.release_indexing && (
                            <p>{result.undated_tracks} catalogue tracks have no verified Spotify date.</p>
                        )}
                        <Ranking
                            title={releaseYear && !history ? `Songs with a verified ${releaseYear} Spotify release` : "Songs"}
                            entries={result.songs}
                            chart={chart}
                            credits={credits}
                            emptyMessage={releaseYear && !history && result.release_indexing
                                ? "Checking this artist’s Spotify release dates…"
                                : releaseYear && !history && result.undated_tracks
                                    ? "No matches among verified dates. Some tracks could not be dated."
                                    : undefined}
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
