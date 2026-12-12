import { useState } from "react";

import type { Artist, Discography } from "../api/musicUniverse";

type Connection = {
    artist: Artist;
    credits: Set<string>;
    relations: Set<string>;
};

function connections(data: Discography) {
    const map = new Map<string, Connection>();
    function entry(artist: Artist): Connection {
        if (!map.has(artist.id)) {
            map.set(artist.id, { artist, credits: new Set(), relations: new Set() });
        }
        return map.get(artist.id)!;
    }
    for (const relation of data.relationships) {
        entry(relation.artist).relations.add(relation.label);
    }
    for (const group of data.groups) {
        for (const artist of group.artists) {
            if (artist.id !== data.artist.id) entry(artist).credits.add(group.title);
        }
    }
    return Array.from(map.values()).sort((a, b) => b.credits.size - a.credits.size);
}

function position(index: number, total: number) {
    const angle = index * 2 * Math.PI / total - Math.PI / 2;
    return { x: 50 + 33 * Math.cos(angle), y: 50 + 35 * Math.sin(angle) };
}

type Props = {
    data: Discography;
    explore: (artist: Artist) => void;
};

export function UniverseConnections({ data, explore }: Props) {
    const [page, setPage] = useState(0);
    const [filter, setFilter] = useState("All");
    const [hover, setHover] = useState("");
    const matches = connections(data).filter((row) => {
        if (filter === "Shared credits") return row.credits.size;
        if (filter === "Relationships") return row.relations.size;
        return true;
    });
    const pages = Math.ceil(matches.length / 6);
    const shown = matches.slice(page * 6, page * 6 + 6);
    const nodes = shown.map((row, index) => ({
        ...row,
        ...position(index, shown.length),
    }));

    return (
        <section className="universe-map" aria-label="Artist connections">
            <div className="universe-orbit" aria-label="Connection map">
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
                    <ellipse cx="50" cy="50" rx="33" ry="35" />
                    <ellipse cx="50" cy="50" rx="24" ry="25" />
                    {nodes.map(({ artist, x, y }) => (
                        <line key={artist.id} x1="50" y1="50" x2={x} y2={y} />
                    ))}
                </svg>
                <strong>{data.artist.name}</strong>
                {nodes.map(({ artist, x, y, credits }) => (
                    <button
                        key={artist.id}
                        style={{ left: `${x}%`, top: `${y}%` }}
                        className={credits.size ? "shared" : "related"}
                        data-active={hover === artist.id}
                        title={artist.name}
                        aria-label={`Explore ${artist.name} on the map`}
                        onClick={() => explore(artist)}
                        onMouseEnter={() => setHover(artist.id)}
                        onMouseLeave={() => setHover("")}
                    >
                        <span>{artist.name}</span>
                    </button>
                ))}
            </div>
            <div className="universe-links">
                <div className="universe-row">
                    <h3>Connections ({matches.length})</h3>
                    <select
                        aria-label="Filter connections"
                        value={filter}
                        onChange={(event) => {
                            setFilter(event.target.value);
                            setPage(0);
                        }}
                    >
                        <option>All</option>
                        <option>Shared credits</option>
                        <option>Relationships</option>
                    </select>
                </div>
                {shown.length === 0 && <p>No matches in the loaded credits and relationships.</p>}
                <ul>
                    {shown.map(({ artist, credits, relations }) => {
                        const details = [...relations];
                        if (credits.size) details.push(`Shared credit on ${[...credits].join(", ")}`);
                        return (
                            <li key={artist.id}>
                                <button
                                    className={credits.size ? "shared" : "related"}
                                    data-active={hover === artist.id}
                                    onMouseEnter={() => setHover(artist.id)}
                                    onMouseLeave={() => setHover("")}
                                    onClick={() => explore(artist)}
                                >
                                    <b>{artist.name}</b>
                                    <small title={details.join(" · ")}>{details.join(" · ")}</small>
                                </button>
                            </li>
                        );
                    })}
                </ul>
                {pages > 1 && (
                    <div className="universe-row">
                        <button disabled={!page} onClick={() => setPage(page - 1)}>Previous</button>
                        <span>{page + 1} / {pages}</span>
                        <button disabled={page + 1 === pages} onClick={() => setPage(page + 1)}>Next</button>
                    </div>
                )}
            </div>
        </section>
    );
}
