import type { ArtistPerformance } from "../api/observatory";

const numbers = new Intl.NumberFormat();

export function ObservatoryReleaseProgress({ artists, indexing }: {
    artists: ArtistPerformance[];
    indexing: boolean;
}) {
    const tracked = artists.filter(({ release_tracks_total }) => !!release_tracks_total);
    if (!tracked.length) return null;

    return (
        <section className="observatory-panel observatory-release-progress" aria-labelledby="release-progress-heading">
            <h2 id="release-progress-heading">{indexing ? "Checking Spotify release dates" : "Spotify release coverage"}</h2>
            {indexing && <p>Year-filter results update as dates are verified.</p>}
            <ul>
                {tracked.map(({ artist, release_tracks_total, release_tracks_pending, undated_tracks }) => {
                    const total = release_tracks_total ?? 0;
                    const pending = release_tracks_pending ?? 0;
                    const checked = total - pending;
                    const verified = total - (undated_tracks ?? 0);
                    const unresolved = checked - verified;
                    const status = pending
                        ? checked ? "Checking" : "Queued"
                        : unresolved ? "Incomplete" : "Complete";

                    return (
                        <li key={artist.id}>
                            <div className="observatory-release-row">
                                <strong>{artist.name}</strong>
                                <span className="observatory-release-status" data-status={status}>{status}</span>
                            </div>
                            <progress
                                aria-label={`${artist.name} · ${checked} of ${total} checked · ${verified} verified`}
                                value={checked}
                                max={total}
                            />
                            <div className="observatory-release-row observatory-release-counts">
                                <span>{numbers.format(checked)} / {numbers.format(total)} checked</span>
                                <span>
                                    {numbers.format(verified)} verified
                                    {unresolved > 0 && ` · ${numbers.format(unresolved)} unresolved`}
                                </span>
                            </div>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}
