import type { ArtistPerformance } from "../api/observatory";

const numbers = new Intl.NumberFormat();
const retryTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export function ObservatoryReleaseProgress({ artists, indexing, fictional = false }: {
    artists: ArtistPerformance[];
    indexing: boolean;
    fictional?: boolean;
}) {
    const tracked = artists.filter(({ release_tracks_total }) => !!release_tracks_total);
    if (!tracked.length) return null;
    const pausedUntil = tracked.find(({ release_retry_at }) => !!release_retry_at)?.release_retry_at;

    return (
        <section className="observatory-panel observatory-release-progress" aria-labelledby="release-progress-heading">
            <h2 id="release-progress-heading">
                {indexing ? "Checking Spotify release dates" : fictional ? "Demo release coverage" : "Spotify release coverage"}
            </h2>
            {indexing && <p>Year-filter results update as dates are verified.</p>}
            {pausedUntil && (
                <p role="status">
                    Spotify paused release-date checks until {retryTime.format(new Date(pausedUntil))}.
                    Results use the dates verified so far.
                </p>
            )}
            <ul>
                {tracked.map(({ artist, release_tracks_total, release_tracks_pending, undated_tracks, release_retry_at }) => {
                    const total = release_tracks_total ?? 0;
                    const pending = release_tracks_pending ?? 0;
                    const checked = total - pending;
                    const verified = total - (undated_tracks ?? 0);
                    const unresolved = checked - verified;
                    const status = release_retry_at ? "Paused" : pending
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
                                    {release_retry_at && ` · ${numbers.format(pending)} waiting`}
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
