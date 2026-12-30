import { useEffect, useRef, useState } from "react";

import { ClipPlayer } from "./audio";
import { demoRecordings, eligibleRecordings } from "./library";
import { LocalRecordingProvider } from "./localProvider";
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
    scanning?: boolean;
}

interface LibraryProps {
    library: LibraryState;
    setLibrary: (state: LibraryState) => void;
    recordings: Recording[];
    onChange: (items: Recording[]) => void;
}

export function ArcadeLibrary({ library, setLibrary, recordings, onChange }: LibraryProps) {
    const { pool, filters } = library;
    const latestPool = useRef(library);
    latestPool.current=library;
    const [message, setMessage] = useState("");
    const [player] = useState(() => new ClipPlayer());
    const input = useRef<HTMLInputElement>(null);
    const manifest = useRef<HTMLInputElement>(null);
    const folder = useRef<HTMLInputElement>(null);
    const [scanning, setScanning] = useState("");
    const scanGeneration = useRef(0);
    useEffect(()=>{folder.current?.setAttribute("webkitdirectory",""); return ()=>{scanGeneration.current++; if(latestPool.current.scanning)setLibrary({pool:latestPool.current.pool,filters:latestPool.current.filters});};},[]);
    const demo = pool[0]?.melody !== undefined;
    const artists = [...new Set(pool.map((track) => track.artist).filter(Boolean))].sort();
    const genres = [...new Set(pool.map((track) => track.genre).filter(Boolean))].sort();
    const years = [...new Set(pool.flatMap(({ year }) => year ? [year] : []))].sort();

    useEffect(() => () => player.dispose(), [player]);

    function update(items: Recording[], next: PoolFilters) {
        player.stop();
        latestPool.current={pool:items,filters:next};
        setLibrary(latestPool.current);
        onChange(eligibleRecordings(items, next));
        setMessage("");
    }

    async function load(files: File[]) {
        const token = ++scanGeneration.current;
        setScanning("Checking files…");
        setLibrary({...library, scanning:true});
        player.stop();
        try {
            const provider = new LocalRecordingProvider();
            const {tracks,skipped} = await provider.prepare(files,(done,total)=>{
                if(token===scanGeneration.current) setScanning(`Checking ${done} of ${total} files…`);
            },()=> token!==scanGeneration.current);
            if(token!==scanGeneration.current) return;
            if (!tracks.length) {
                setMessage("No playable audio found. Your current selection is unchanged.");
                return;
            }
            update(tracks,{});
            setMessage(`${tracks.length} playable tracks${skipped ? ` · ${skipped} duplicates, unsupported, short or silent files skipped` : ""}.`);
        } catch {
            if(token===scanGeneration.current)setMessage("The browser could not prepare these local files.");
        } finally {if(token===scanGeneration.current){setScanning("");setLibrary({pool:latestPool.current.pool, filters:latestPool.current.filters});}}
    }

    async function preview(track: Recording) {
        setMessage("");
        try {
            await player.play(track, Math.min(5,track.duration??5), 42);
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
                {!demo && <button type="button" disabled={!!scanning} onClick={() => update(demoRecordings, {})}>
                    Use demo
                </button>}
                <button type="button" disabled={!!scanning} onClick={() => input.current?.click()}>Choose audio files</button>
                <button type="button" disabled={!!scanning} onClick={()=>folder.current?.click()}>Choose folder</button>
                <input ref={folder} hidden type="file" multiple aria-label="Local audio folder" onChange={({target})=>{if(target.files?.length)void load([...target.files]);target.value="";}}/>
                <input
                    ref={input}
                    hidden
                    type="file"
                    accept="audio/*"
                    multiple
                    aria-label="Local audio files"
                    onChange={({ target }) => {
                        if (target.files?.length) void load([...target.files]);
                        target.value = "";
                    }}
                />
            </div>
            <p>
                {demo && "Practise these fictional tunes before you play. "}
                Choose permitted local audio files or a folder. MP3 tags are read when available; other formats use Artist - Title names. Audio stays in this tab.
            </p>
            {scanning && <div className="arcade-pool-line"><p role="status">{scanning}</p>
                <button type="button" onClick={()=>{scanGeneration.current++;setScanning("");setLibrary({pool,filters});setMessage("Scan cancelled. Current library unchanged.");}}>Cancel scan</button>
            </div>}{message && <p role="status">{message}</p>}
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
                        <button type="button" disabled={!!scanning} onClick={() => manifest.current?.click()}>Load track notes</button>
                    </>
                )}
                <fieldset disabled={!!scanning} className="arcade-pool-line">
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
                        <>
                            <label>From year
                                <select value={filters.fromYear ?? ""} onChange={e=>update(pool,{...filters,fromYear:Number(e.target.value)||undefined})}>
                                    <option value="">Any</option>{years.map(year=><option key={year}>{year}</option>)}
                                </select>
                            </label>
                            <label>Through year
                                <select value={filters.toYear ?? ""} onChange={e=>update(pool,{...filters,toYear:Number(e.target.value)||undefined})}>
                                    <option value="">Any</option>{years.map(year=><option key={year}>{year}</option>)}
                                </select>
                            </label>
                        </>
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
                </fieldset>
                {pool.some((track) => track.discovered || track.lastPlayed) && (
                    <fieldset disabled={!!scanning} className="arcade-pool-line">
                        {periodFields.map(([field, label]) => (
                            <label key={field}>{label}
                                <input
                                    type="date"
                                    value={filters[field] ?? ""}
                                    onChange={(event) => update(pool, { ...filters, [field]: event.target.value })}
                                />
                            </label>
                        ))}
                    </fieldset>
                )}
                {recordings.length === 0 && <p>No matches. Widen your filters to add tracks.</p>}
                <ul>
                    {recordings.map((track) => (
                        <li key={track.id}>
                            <button type="button" disabled={!!scanning} onClick={() => void preview(track)}>
                                ▶ {track.title}
                            </button>
                            <span>{track.artist}{track.duration ? " · "+ Math.floor(track.duration/60)+":"+String(Math.floor(track.duration%60)).padStart(2,"0"):""}</span>
                        </li>
                    ))}
                </ul>
            </details>
        </section>
    );
}
