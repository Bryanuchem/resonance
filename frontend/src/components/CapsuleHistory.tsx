import { lazy, Suspense, useMemo, useState, type FormEvent } from "react";

import type { HistoryFilters, HistoryPage } from "../api/timeCapsule";
import { formatCapsuleDate, formatListeningTime, formatPlays } from "../utils/capsuleDate";
import { CapsuleRankings } from "./CapsuleRankings";

const CapsuleTrend = lazy(() => import("./CapsuleTrend"));

interface CapsuleHistoryProps {
    data?: HistoryPage;
    filters: HistoryFilters;
    onFilter: (filters: HistoryFilters) => void;
    onPage: (offset: number) => void;
}

const listenTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function ArtistComparison({ data, selected }: { data: HistoryPage; selected: string[] }) {
    return (
        <section className="capsule-rank-grid" aria-label="Selected artist statistics">
            {selected.map((name) => {
                const row = data.artists.find(({ label }) => label === name);
                const top = data.tracks.find(({ artist }) => artist === name);
                const time = row?.played_ms ?? 0;
                const share = data.played_ms ? time / data.played_ms : 0;
                return (
                    <article className="capsule-card capsule-comparison" key={name}>
                        <h3>{name}</h3>
                        <strong>{formatListeningTime(time)}</strong> · {formatPlays(row?.plays ?? 0)}
                        {data.played_ms > 0 && (
                            <>
                                <div className="capsule-bar" aria-hidden="true">
                                    <span style={{ width: share * 100 + "%" }} />
                                </div>
                                <small>{(share * 100).toFixed(1)}% of their combined listening time</small>
                            </>
                        )}
                        {top && <p>Top song by time · {top.title}</p>}
                    </article>
                );
            })}
        </section>
    );
}

export function CapsuleHistory({ data, filters, onFilter, onPage }: CapsuleHistoryProps) {
    const { start, end, artist, compare } = filters;
    const [filterError, setFilterError] = useState("");
    const selected = useMemo(() => [...new Set([artist, compare].filter(Boolean))], [artist, compare]);

    function applyFilters(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const fields = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
        const from = String(fields.get("start"));
        const singleDay = fields.get("period") === "day";
        const through = singleDay ? from : String(fields.get("end"));
        if ((singleDay && !from) || (from && through && from > through)) {
            setFilterError(singleDay ? "Choose a From date first." : "Through must be on or after From.");
            return;
        }
        const artistName = (field: string) => {
            const name = String(fields.get(field)).trim();
            const available = data?.available_artists ?? [];
            if (!name || available.includes(name)) return name;
            const search = name.toLocaleLowerCase();
            return available.find((label) => label.toLocaleLowerCase() === search) ?? name;
        };
        const first = artistName("artist");
        const second = artistName("compare");
        if (first && first === second) {
            setFilterError("Choose two different artists to compare.");
            return;
        }
        const unknown = [first, second].find((name) => name && !data?.available_artists?.includes(name));
        if (unknown && data?.available_artists?.length) {
            setFilterError("Choose an artist in your history. No match for “" + unknown + "”.");
            return;
        }
        setFilterError("");
        onFilter({ start: from, end: through, artist: first || second, compare: first ? second : "" });
    }

    return (
        <>
            <section className="capsule-history-heading">
                <h2>Full History</h2>
                <form key={JSON.stringify(filters)} className="capsule-filters" onSubmit={applyFilters}>
                    <label>From <input type="date" name="start" defaultValue={start} /></label>
                    <label>Through <input type="date" name="end" defaultValue={end} /></label>
                    <label>
                        Artist
                        <input
                            name="artist"
                            list="capsule-artist-names"
                            defaultValue={artist}
                            placeholder="All artists"
                            maxLength={500}
                        />
                    </label>
                    <label>
                        Compare with
                        <input
                            name="compare"
                            list="capsule-artist-names"
                            defaultValue={compare}
                            placeholder="Optional"
                            maxLength={500}
                        />
                    </label>
                    <datalist id="capsule-artist-names">
                        {data?.available_artists?.map((name) => <option key={name} value={name} />)}
                    </datalist>
                    <button type="submit">Apply filters</button>
                    <button type="submit" name="period" value="day">Use From date only</button>
                    {(start || end) && (
                        <button type="button" onClick={() => {
                            setFilterError("");
                            onFilter({ ...filters, start: "", end: "" });
                        }}>All time</button>
                    )}
                    {selected.length > 0 && <button type="button" onClick={() => {
                        setFilterError("");
                        onFilter({ ...filters, artist: "", compare: "" });
                    }}>All artists</button>}
                </form>
                {filterError && <p role="alert">{filterError}</p>}
            </section>
            {data && (data.streams ? (
                <>
                    {selected.length === 1 && (
                        <h3 className="capsule-selection">
                            {selected[0]}
                            {start && start === end && " · " + formatCapsuleDate(start)}
                        </h3>
                    )}
                    {selected.length === 2 && <ArtistComparison data={data} selected={selected} />}
                    <dl className="capsule-history-totals">
                        <div className="capsule-card">
                            <dt>Listening time</dt>
                            <dd>{formatListeningTime(data.played_ms)}</dd>
                        </div>
                        <div className="capsule-card">
                            <dt>Plays</dt>
                            <dd>{data.streams.toLocaleString()}</dd>
                        </div>
                        <div className="capsule-card">
                            <dt>Songs</dt>
                            <dd>{data.tracks.length.toLocaleString()}</dd>
                        </div>
                        <div className="capsule-card">
                            <dt>{selected.length ? "Albums" : "Artists"}</dt>
                            <dd>{(selected.length ? data.albums : data.artists).length.toLocaleString()}</dd>
                        </div>
                    </dl>
                    {data.activity?.length > 0 && (
                        <Suspense fallback={<p role="status" className="capsule-card">Loading listening trend…</p>}>
                            <CapsuleTrend items={data.activity} selected={selected} />
                        </Suspense>
                    )}
                    <CapsuleRankings
                        data={data}
                        singleArtist={selected.length === 1}
                        onArtist={(name) => onFilter({ ...filters, artist: name, compare: "" })}
                    />
                    <section className="capsule-card">
                        <h3>Listening timeline</h3>
                        <ul className="capsule-timeline">
                            {data.listens.map((listen, index) => (
                                <li key={listen.ended_at + listen.title + index}>
                                    <div>
                                        <strong>{listen.title}</strong>
                                        <p>
                                            {listen.artist ?? "Unknown artist"}
                                            {listen.album && " · " + listen.album}
                                        </p>
                                    </div>
                                    <div>
                                        <time dateTime={listen.ended_at}>
                                            {listenTime.format(new Date(listen.ended_at))}
                                        </time>
                                        <p>
                                            {formatListeningTime(listen.played_ms)}
                                            {listen.skipped && " · Skipped"}
                                        </p>
                                    </div>
                                </li>
                            ))}
                        </ul>
                        <nav className="capsule-pagination" aria-label="History pages">
                            <button
                                type="button"
                                disabled={!data.offset}
                                onClick={() => onPage(Math.max(0, data.offset - 50))}
                            >
                                Previous page
                            </button>
                            <span>
                                {data.offset + 1}–{data.offset + data.listens.length}
                                {" of "}{data.streams.toLocaleString()}
                            </span>
                            <button
                                type="button"
                                disabled={data.offset + data.listens.length >= data.streams}
                                onClick={() => onPage(data.offset + data.listens.length)}
                            >
                                Next page
                            </button>
                        </nav>
                    </section>
                </>
            ) : <p className="capsule-empty">No plays match these filters.</p>)}
        </>
    );
}
