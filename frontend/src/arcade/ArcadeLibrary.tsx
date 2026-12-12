import { useEffect, useRef, useState } from "react";

import { ClipPlayer } from "./audio";
import { demoRecordings, eligibleRecordings, localRecordings } from "./library";
import { applyNotes } from "./metadata";
import type { PoolFilters, Recording } from "./types";

import "./library.css";

const periodFields = [
    ["discoveredFrom", "Discovered from"],
    ["discoveredTo", "Discovered through"],
    ["lastPlayedFrom", "Last played from"],
    ["lastPlayedTo", "Last played through"],
] as const;

export interface LibraryState {
    pool: Recording[];
    filters: PoolFilters;
}

interface LibraryProps {
    library: LibraryState;
    setLibrary: (state: LibraryState) => void;
    recordings: Recording[];
    onChange: (items: Recording[]) => void;
}

export function ArcadeLibrary({ library, setLibrary, recordings, onChange }: LibraryProps) {
    const { pool, filters } = library;
    const [message, setMessage] = useState("");
    const [player] = useState(() => new ClipPlayer());
    const input = useRef<HTMLInputElement>(null);
    const manifest = useRef<HTMLInputElement>(null);
    const demo = pool[0]?.melody !== undefined;
    const artists = [...new Set(pool.map((track) => track.artist).filter(Boolean))].sort();
    const genres = [...new Set(pool.map((track) => track.genre).filter(Boolean))].sort();
    const years = [...new Set(pool.flatMap(({ year }) => year ? [year] : []))].sort();

    useEffect(() => () => player.dispose(), [player]);

    function update(items: Recording[], next: PoolFilters) {
        player.stop();
        setLibrary({ pool: items, filters: next });
        onChange(eligibleRecordings(items, next));
        setMessage("");
    }

    function load(files: File[]) {
        const tracks = localRecordings(files);
        if (!tracks.length) {
            setMessage("Choose audio files such as MP3 or WAV. Your current selection is unchanged.");
            return;
        }
        update(tracks, {});
        if (tracks.length < files.length) {
            setMessage((files.length - tracks.length) + " duplicates or unsupported files skipped.");
        }
    }

    async function preview(track: Recording) {
        setMessage("");
        try {
            await player.play(track, 5, 42);
        } catch (error) {
            setMessage(error instanceof Error ? error.message : "Could not play this clip.");
        }
    }

    async function readNotes(file: File) {
        try {
            if (file.size > 2_000_000) throw new Error("Choose a notes file under 2 MB.");
            const tracks = applyNotes(pool, await file.text());
            update(tracks, {});
            setMessage("Notes applied. Choose filters to narrow your pool.");
        } catch (error) {
            const invalid = error instanceof SyntaxError || !(error instanceof Error);
            setMessage(invalid ? "Choose a valid JSON file of local track notes." : error.message);
        }
    }

    return (
        <section className="arcade-library" aria-label="Clip library">
            <div className="arcade-pool-line">
                <strong>{demo ? "Original demo tunes" : "Local recordings"}</strong>
                <span>{recordings.length} of {pool.length} selected</span>
                {!demo && <button type="button" onClick={() => update(demoRecordings, {})}>
                    Use demo
                </button>}
                <button type="button" onClick={() => input.current?.click()}>Choose audio files</button>
                <input
                    ref={input}
                    hidden
                    type="file"
                    accept="audio/*"
                    multiple
                    aria-label="Local audio files"
                    onChange={({ target }) => {
                        if (target.files?.length) load([...target.files]);
                        target.value = "";
                    }}
                />
            </div>
            <p>
                {demo && "Practise these fictional tunes before you play. "}
                Choose permitted files named Artist - Title. Audio stays in this tab.
            </p>
            {message && <p role="alert">{message}</p>}
            <details onToggle={(event) => { if (!event.currentTarget.open) player.stop(); }}>
                <summary>Practise clips & filter the pool</summary>
                {!demo && (
                    <>
                        <p>
                            Optional · supply your own genre, year and play counts using
                            {" "}<code>examples/arcade-notes.json</code>. Use independently kept notes only.
                        </p>
                        <input
                            hidden
                            ref={manifest}
                            type="file"
                            accept=".json"
                            aria-label="Track notes"
                            onChange={({ target }) => {
                                if (target.files?.[0]) void readNotes(target.files[0]);
                                target.value = "";
                            }}
                        />
                        <button type="button" onClick={() => manifest.current?.click()}>Load track notes</button>
                    </>
                )}
                <div className="arcade-pool-line">
                    <label>Artist
                        <select
                            value={filters.artist ?? ""}
                            onChange={(event) => update(pool, { ...filters, artist: event.target.value })}
                        >
                            <option value="">All artists</option>
                            {artists.map((name) => <option key={name}>{name}</option>)}
                        </select>
                    </label>
                    {genres.length > 0 && (
                        <label>Genre
                            <select
                                value={filters.genre ?? ""}
                                onChange={(event) => update(pool, { ...filters, genre: event.target.value })}
                            >
                                <option value="">Any genre</option>
                                {genres.map((name) => <option key={name}>{name}</option>)}
                            </select>
                        </label>
                    )}
                    {years.length > 0 && (
                        <label>Released
                            <select
                                value={filters.fromYear ?? ""}
                                onChange={(event) => {
                                    const year = Number(event.target.value) || undefined;
                                    update(pool, { ...filters, fromYear: year, toYear: year });
                                }}
                            >
                                <option value="">Any year</option>
                                {years.map((year) => <option key={year}>{year}</option>)}
                            </select>
                        </label>
                    )}
                    {pool.some((track) => track.plays !== undefined || track.favourite) && (
                        <label>{demo ? "Demo familiarity" : "Familiarity"}
                            <select
                                value={filters.familiarity ?? "All"}
                                onChange={(event) => update(pool, {
                                    ...filters,
                                    familiarity: event.target.value as PoolFilters["familiarity"],
                                })}
                            >
                                {["All", "Favourites", "Frequent", "Deep cuts", "Forgotten"].map((value) =>
                                    <option key={value}>{value}</option>)}
                            </select>
                        </label>
                    )}
                    <button type="button" onClick={() => update(pool, {})}>Reset filters</button>
                </div>
                {pool.some((track) => track.discovered || track.lastPlayed) && (
                    <div className="arcade-pool-line">
                        {periodFields.map(([field, label]) => (
                            <label key={field}>{label}
                                <input
                                    type="date"
                                    value={filters[field] ?? ""}
                                    onChange={(event) => update(pool, { ...filters, [field]: event.target.value })}
                                />
                            </label>
                        ))}
                    </div>
                )}
                {recordings.length === 0 && <p>No matches. Widen your filters to add tracks.</p>}
                <ul>
                    {recordings.map((track) => (
                        <li key={track.id}>
                            <button type="button" onClick={() => void preview(track)}>
                                ▶ {track.title}
                            </button>
                            <span>{track.artist}</span>
                        </li>
                    ))}
                </ul>
            </details>
        </section>
    );
}
