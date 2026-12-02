import type { ArtistPerformance, RankedListen } from "../api/observatory";

const numbers = new Intl.NumberFormat();

function Ranking({ title, entries }: { title: string; entries: RankedListen[] }) {
    return (
        <div>
            <h4>{title}</h4>
            {entries.length ? (
                <ol>
                    {entries.map((entry) => (
                        <li key={entry.id}>
                            <span>{entry.title}</span>
                            <strong>{numbers.format(entry.listens)}</strong>
                        </li>
                    ))}
                </ol>
            ) : <p>No mapped results for these filters.</p>}
        </div>
    );
}

export function ObservatoryRankings({ artists }: { artists: ArtistPerformance[] }) {
    return (
        <section className="observatory-leaders" aria-labelledby="leaders-heading">
            <h2 id="leaders-heading">Top songs and albums</h2>
            <div className="observatory-leader-grid">
                {artists.map(({ artist, listens, songs, albums }) => (
                    <article className="observatory-panel" key={artist.id}>
                        <div className="observatory-artist-heading">
                            <h3>{artist.name}</h3>
                            <span>{numbers.format(listens)} community listens</span>
                        </div>
                        <Ranking title="Songs" entries={songs} />
                        <Ranking title="Albums" entries={albums} />
                    </article>
                ))}
            </div>
        </section>
    );
}
