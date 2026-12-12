import { useState } from "react";

import type { HistoryPage, HistoryTotal } from "../api/timeCapsule";
import { formatListeningTime, formatPlays } from "../utils/capsuleDate";

interface RankProps {
    title: string;
    items: HistoryTotal[];
    onArtist?: (name: string) => void;
    byPlays: boolean;
}

function RankedList({ title, items, onArtist, byPlays }: RankProps) {
    const [query, setQuery] = useState("");
    const [limit, setLimit] = useState(20);
    const search = query.trim().toLocaleLowerCase();
    const matches = items.filter(({ label }) => label.toLocaleLowerCase().includes(search));
    if (byPlays) matches.sort((a, b) => (b.plays ?? 0) - (a.plays ?? 0));
    const peak = Math.max(1, byPlays ? matches[0]?.plays ?? 0 : matches[0]?.played_ms ?? 0);

    return (
        <section className="capsule-card">
            <h3>{title} · {items.length.toLocaleString()}</h3>
            <label className="capsule-rank-search">
                Search {title.toLowerCase()}
                <input
                    type="search"
                    value={query}
                    onChange={(event) => {
                        setQuery(event.target.value);
                        setLimit(20);
                    }}
                />
            </label>
            {matches.length === 0 && <p>No matches in this list.</p>}
            <ol className="capsule-ranks">
                {matches.slice(0, limit).map((item, index) => {
                    const time = formatListeningTime(item.played_ms);
                    const plays = formatPlays(item.plays ?? 0);
                    const amount = byPlays ? item.plays ?? 0 : item.played_ms;
                    return (
                        <li key={JSON.stringify([item.title, item.artist, item.label])}>
                            <span className="capsule-place">{index + 1}</span>
                            <div>
                                {onArtist ? (
                                    <button type="button" onClick={() => onArtist(item.label)}>
                                        {item.label}
                                    </button>
                                ) : (
                                    <>
                                        <span>{item.title ?? item.label}</span>
                                        <small>{item.artist}</small>
                                    </>
                                )}
                            </div>
                            <div className="capsule-rank-value">
                                {byPlays ? plays : time}
                                <small>{byPlays ? time : plays}</small>
                            </div>
                            <div className="capsule-bar" aria-hidden="true">
                                <span style={{ width: (amount / peak) * 100 + "%" }} />
                            </div>
                        </li>
                    );
                })}
            </ol>
            {matches.length > limit && (
                <button type="button" className="capsule-more" onClick={() => setLimit(limit + 50)}>
                    Show more {title.toLowerCase()} · {limit} of {matches.length.toLocaleString()}
                </button>
            )}
        </section>
    );
}

interface RankingsProps {
    data: HistoryPage;
    onArtist: (name: string) => void;
    singleArtist: boolean;
}

export function CapsuleRankings({ data, onArtist, singleArtist }: RankingsProps) {
    const [byPlays, setByPlays] = useState(false);
    const [albums, setAlbums] = useState(false);
    const showAlbums = singleArtist || albums;
    return (
        <section aria-label="Rankings">
            <div className="capsule-chart-heading">
                <h3>Most listened to</h3>
                <label>
                    Rank by{" "}
                    <select value={byPlays ? "plays" : "time"} onChange={(event) => {
                        setByPlays(event.target.value === "plays");
                    }}>
                        <option value="time">Listening time</option>
                        <option value="plays">Plays</option>
                    </select>
                </label>
                {!singleArtist && (
                    <button type="button" onClick={() => setAlbums(!albums)}>
                        {albums ? "Show artists" : "Show albums"}
                    </button>
                )}
            </div>
            <div className="capsule-rank-grid">
                <RankedList
                    key={showAlbums ? "albums" : "artists"}
                    title={showAlbums ? "Albums" : "Artists"}
                    items={showAlbums ? data.albums : data.artists}
                    onArtist={showAlbums ? undefined : onArtist}
                    byPlays={byPlays}
                />
                <RankedList title="Songs" items={data.tracks} byPlays={byPlays} />
            </div>
        </section>
    );
}
