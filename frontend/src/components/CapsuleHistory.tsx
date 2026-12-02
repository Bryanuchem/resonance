import type { FormEvent } from "react";

import type { HistoryPage, HistoryTotal } from "../api/timeCapsule";
import { formatListeningTime } from "../utils/capsuleDate";

interface CapsuleHistoryProps {
    data?: HistoryPage;
    start: string;
    end: string;
    onFilter: (start: string, end: string) => void;
    onPage: (offset: number) => void;
}

const listenTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const monthLabel = new Intl.DateTimeFormat(undefined, {
    year: "numeric", month: "short", timeZone: "UTC",
});

function RankedList({ title, items }: { title: string; items: HistoryTotal[] }) {
    return (
        <section className="capsule-card">
            <h3>{title}</h3>
            <ol className="capsule-ranks">
                {items.map((item) => (
                    <li key={item.label}>
                        <span>{item.label}</span>
                        <span>{formatListeningTime(item.played_ms)}</span>
                    </li>
                ))}
            </ol>
        </section>
    );
}

function MonthlyActivity({ items }: { items: HistoryTotal[] }) {
    const highest = items.reduce((maximum, item) => Math.max(maximum, item.played_ms), 1);
    return (
        <section className="capsule-card">
            <h3>Listening by month</h3>
            <ul className="capsule-months">
                {items.map((item) => (
                    <li key={item.label}>
                        <time dateTime={item.label}>
                            {monthLabel.format(new Date(item.label + "-01T00:00:00Z"))}
                        </time>
                        <meter
                            aria-label={"Listening time in " + item.label}
                            max={highest}
                            value={item.played_ms}
                        />
                        <span>{formatListeningTime(item.played_ms)}</span>
                    </li>
                ))}
            </ul>
        </section>
    );
}

export function CapsuleHistory({ data, start, end, onFilter, onPage }: CapsuleHistoryProps) {
    function applyDates(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const dates = new FormData(event.currentTarget);
        onFilter(String(dates.get("start")), String(dates.get("end")));
    }

    return (
        <>
            <section className="capsule-history-heading">
                <h2>Full History</h2>
                <form key={start + "/" + end} className="capsule-filters" onSubmit={applyDates}>
                    <label>From <input type="date" name="start" defaultValue={start} /></label>
                    <label>Through <input type="date" name="end" defaultValue={end} /></label>
                    <button type="submit">Apply dates</button>
                    {(start || end) && (
                        <button type="button" onClick={() => onFilter("", "")}>Clear dates</button>
                    )}
                </form>
            </section>
            {data && (data.streams ? (
                <>
                    <p className="capsule-history-total">
                        <strong>{formatListeningTime(data.played_ms)}</strong>
                        {" across "}{data.streams.toLocaleString()} {data.streams === 1 ? "stream" : "streams"}
                    </p>
                    <MonthlyActivity items={data.months} />
                    <div className="capsule-rank-grid">
                        <RankedList title="Top artists by listening time" items={data.artists} />
                        <RankedList title="Top tracks by listening time" items={data.tracks} />
                    </div>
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
            ) : <p className="capsule-empty">No listening history for this date range.</p>)}
        </>
    );
}
