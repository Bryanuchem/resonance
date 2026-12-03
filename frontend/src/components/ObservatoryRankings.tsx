import type { ArtistPerformance, RankedStream } from "../api/observatory";
import { ObservatorySong, type SongCredits } from "./ObservatorySong";

const numbers = new Intl.NumberFormat();

function Ranking({ title, entries, chart, credits, emptyMessage, fictional }: {
    title: string;
    entries: RankedStream[];
    chart: boolean;
    credits?: SongCredits;
    emptyMessage?: string;
    fictional?: boolean;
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
                            {entry.release_date && (
                                <small> · {fictional ? "Demo release" : "Spotify edition"} {entry.release_date}</small>
                            )}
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
    fictional = false,
    releaseYear,
    credits,
}: {
    artists: ArtistPerformance[];
    chart: boolean;
    history?: boolean;
    fictional?: boolean;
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
                            {!history && !fictional && <a
                                href={`https://kworb.net/spotify/artist/${result.artist.id}${chart ? "" : "_songs"}.html`}
                            >Source ↗</a>}
                        </div>
                        {result.daily !== null && <p>{numbers.format(result.daily)} daily streams</p>}
                        {result.songs_as_of && <p>Songs snapshot · {result.songs_as_of}</p>}
                        {!!result.undated_tracks && !result.release_indexing && (
                            <p>
                                {result.undated_tracks} {result.undated_tracks === 1 ? "track has" : "tracks have"} no verified release date.
                            </p>
                        )}
                        <Ranking
                            title={releaseYear && !history ? `Songs with a verified ${releaseYear} release` : "Songs"}
                            entries={result.songs}
                            chart={chart}
                            credits={credits}
                            fictional={fictional}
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
                        ) : ((!fictional && history) || (!history && !releaseYear)) && (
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
