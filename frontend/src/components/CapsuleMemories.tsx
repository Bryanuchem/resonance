import type { HistoryOverview } from "../api/timeCapsule";
import {
    formatCapsuleDate,
    formatListeningTime,
    localDate,
    moveCapsuleDate,
} from "../utils/capsuleDate";

interface CapsuleMemoriesProps {
    day: string;
    overview?: HistoryOverview;
    onDate: (day: string) => void;
    onHistory: (day: string) => void;
}

const grooveHeights = [
    3, 7, 12, 5, 16, 22, 10, 27, 33, 20, 41, 26,
    50, 35, 24, 39, 16, 29, 13, 21, 11, 6, 10, 4,
];

export function CapsuleMemories({ day, overview, onDate, onHistory }: CapsuleMemoriesProps) {
    const today = localDate();
    const nearbyDay = overview?.nearby_day;

    return (
        <>
            <section className="capsule-hero" aria-labelledby="capsule-day">
                <div>
                    <h2 id="capsule-day">{formatCapsuleDate(day, false)}</h2>
                    <p className="capsule-hero-description">
                        See what you played on this calendar date across your listening history.
                    </p>
                    <div className="capsule-date-control">
                        <button
                            type="button"
                            aria-label="Previous date"
                            onClick={() => onDate(moveCapsuleDate(day, -1))}
                        >
                            ‹
                        </button>
                        <input
                            type="date"
                            aria-label="Pick a date"
                            value={day}
                            onChange={(event) => {
                                if (event.target.value) onDate(event.target.value);
                            }}
                        />
                        <button
                            type="button"
                            aria-label="Next date"
                            onClick={() => onDate(moveCapsuleDate(day, 1))}
                        >
                            ›
                        </button>
                        {day !== today && (
                            <button type="button" onClick={() => onDate(today)}>Today</button>
                        )}
                    </div>
                </div>
                <div className="capsule-groove" aria-hidden="true">
                    {grooveHeights.map((height, index) => (
                        <i key={index} style={{ height: height + "%" }} />
                    ))}
                </div>
            </section>

            {overview && (
                <section aria-labelledby="capsule-memories-heading">
                    <h2 id="capsule-memories-heading" className="capsule-section-heading">
                        Listening memories
                    </h2>
                    {overview.memories.length > 0 ? (
                        <ul className="capsule-memories">
                            {overview.memories.map((memory) => {
                                const {
                                    day: memoryDate, highlight, highlight_plays, highlight_played_ms,
                                    streams, played_ms,
                                } = memory;
                                return (
                                    <li key={memoryDate}>
                                        <time dateTime={memoryDate}>{formatCapsuleDate(memoryDate)}</time>
                                        <div>
                                            <p>Most played · {highlight_plays} {highlight_plays === 1 ? "play" : "plays"}</p>
                                            <h3>{highlight.title}</h3>
                                            <p>
                                                {highlight.artist ?? "Unknown artist"}
                                                {" · "}{formatListeningTime(highlight_played_ms)} for this track
                                            </p>
                                            <p>
                                                {streams.toLocaleString()} {streams === 1 ? "play" : "plays"} that day
                                                {" · "}{formatListeningTime(played_ms)} listened
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            aria-label={"View day " + formatCapsuleDate(memoryDate)}
                                            onClick={() => onHistory(memoryDate)}
                                        >
                                            View day <span aria-hidden="true">↗</span>
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    ) : (
                        <div className="capsule-empty">
                            <h3>
                                {overview.first_day
                                    ? "No listens recorded for " + formatCapsuleDate(day, false)
                                    : overview.imports_paused
                                        ? "Imports are paused"
                                        : "Your listening history starts with an import"}
                            </h3>
                            {nearbyDay ? (
                                <button type="button" onClick={() => onDate(nearbyDay)}>
                                    Browse {formatCapsuleDate(nearbyDay, false)}
                                </button>
                            ) : !overview.first_day && !overview.imports_paused && (
                                <p>Open the import inbox below to get started.</p>
                            )}
                        </div>
                    )}
                </section>
            )}
        </>
    );
}
