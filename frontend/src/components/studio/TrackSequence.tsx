import { useState, type DragEvent } from "react";

import {
    insertTrack, moveSelection, moveSelectionBy, moveToSection, sectionOf, sectionRuns,
    timingLabel, trackKey, transfer, type PlaylistTrack, type Sequence,
} from "../../utils/playlist";
import { spotifyLink, TrackArt, TrackDuration } from "./StudioVisuals";

export function TrackCredit({ track }: { track: PlaylistTrack }) {
    const link = spotifyLink(track);
    return <>
        <TrackArt track={track} />
        <div className="studio-credit">
            {link ? <a href={link} target="_blank" rel="noreferrer">{track.title}</a> : <strong>{track.title}</strong>}
            <small>{track.artist}</small>
            {track.note && <em>{track.note}</em>}
        </div>
    </>;
}

export const candidateDragType = "application/x-resonance-candidate";
const sequenceDragType = "application/x-resonance-sequence";

interface Props {
    sequence: Sequence;
    change: (next: Sequence) => void;
    audition: (id: string) => void;
    auditionId?: string;
}

export function TrackSequence({ sequence, change, audition, auditionId }: Props) {
    const [editing, setEditing] = useState("");
    const [selection, setSelection] = useState<string[]>([]);
    const [dragging, setDragging] = useState("");
    const [dropTarget, setDropTarget] = useState<{ id: string; after: boolean } | null>(null);
    const [targetSection, setTargetSection] = useState("");
    const { tracks, candidates } = sequence;
    const selected = tracks.filter((track) => selection.includes(track.id)).map((track) => track.id);
    const seen = new Set<string>();
    const runs = new Map(sectionRuns(tracks).map((run) => [run.start, run]));
    const sections = [...new Set(tracks.map(sectionOf))].filter(Boolean);

    function drop(event: DragEvent, index: number, section?: string) {
        event.preventDefault();
        const candidateId = event.dataTransfer.getData(candidateDragType);
        const candidate = candidates.find((row) => row.id === candidateId);
        if (candidate) {
            const repeated = [...tracks, ...candidates].some((row) => row.id !== candidate.id && trackKey(row) === trackKey(candidate));
            if (!repeated || window.confirm("“" + candidate.title + "” is already in the sequence. Add again?")) {
                const next = insertTrack(sequence, candidate, index);
                if (section !== undefined) {
                    change({ ...next, tracks: next.tracks.map((row) => row.id === candidate.id ? { ...row, section } : row) });
                } else change(next);
            }
        } else {
            const id = event.dataTransfer.getData(sequenceDragType);
            if (tracks.some((track) => track.id === id)) {
                change(moveSelection(sequence, selected.includes(id) ? selected : [id], index, section));
            }
        }
        setDragging("");
        setDropTarget(null);
    }

    function acceptsDrop(event: DragEvent) {
        return event.dataTransfer.types.includes(candidateDragType) || event.dataTransfer.types.includes(sequenceDragType);
    }

    return <>
        <div className="studio-sequence-tools">
            <label className="studio-check"><input type="checkbox" checked={tracks.length > 0 && selected.length === tracks.length}
                disabled={!tracks.length} onChange={(e) => setSelection(e.target.checked ? tracks.map((track) => track.id) : [])} />
                <span>{selected.length ? selected.length + " selected" : "Select all"}</span>
            </label>
            <small>Drop or move into a section · select to edit groups</small>
        </div>
        {selected.length > 0 && <div className="studio-bulk">
            <div className="studio-actions">
                <button onClick={() => change(moveSelectionBy(sequence, selected, -1))}>↑ Move selected</button>
                <button onClick={() => change(moveSelectionBy(sequence, selected, 1))}>↓ Move selected</button>
                <button onClick={() => {
                    const moving = tracks.filter((track) => selected.includes(track.id));
                    change({ ...sequence, tracks: tracks.filter((track) => !selected.includes(track.id)),
                        candidates: [...candidates, ...moving] });
                    setSelection([]);
                }}>Hold selected</button>
                <button onClick={() => setSelection([])}>Clear</button>
            </div>
            <form className="studio-actions" onSubmit={(e) => {
                e.preventDefault();
                change(moveToSection(sequence, selected, targetSection));
                setTargetSection("");
            }}>
                <input aria-label="Section for selected tracks" list="studio-sections" value={targetSection}
                    maxLength={80} placeholder="New or existing section" onChange={(e) => setTargetSection(e.target.value)} />
                <datalist id="studio-sections">{sections.map((section) => <option key={section} value={section} />)}</datalist>
                <button>Move to section</button>
            </form>
        </div>}
        {!tracks.length && <div className="studio-info"><h3>Choose an opener</h3><p>Add a track or bring a candidate into the sequence.</p></div>}
        <ol className="studio-list studio-sequence" aria-label="Track sequence">
            {tracks.map((track, index) => {
                const key = trackKey(track);
                const repeated = seen.has(key);
                seen.add(key);
                const open = editing === track.id;
                const run = runs.get(index);
                const target = dropTarget?.id === track.id;
                return <li key={track.id} id={"studio-track-" + track.id}
                    className={["studio-track-card", dragging === track.id ? "is-dragging" : "",
                        selected.includes(track.id) ? "is-selected" : "", auditionId === track.id ? "is-audition" : "",
                        target ? dropTarget.after ? "drop-after" : "drop-before" : ""].join(" ")}>
                    {run && <div className="studio-section-divider">
                        <span><i />{run.name || "Unsectioned"}</span>
                        <small>{run.tracks.length} {run.tracks.length === 1 ? "track" : "tracks"} · {timingLabel(run.tracks)}</small>
                    </div>}
                    <div className="studio-track-row" draggable={!open}
                        onDragStart={(event) => {
                            event.dataTransfer.setData(sequenceDragType, track.id);
                            event.dataTransfer.effectAllowed = "move";
                            setDragging(track.id);
                        }}
                        onDragOver={(event) => {
                            if (!acceptsDrop(event)) return;
                            event.preventDefault();
                            const box = event.currentTarget.getBoundingClientRect();
                            setDropTarget({ id: track.id, after: event.clientY > box.top + box.height / 2 });
                        }}
                        onDragLeave={(event) => {
                            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTarget(null);
                        }}
                        onDragEnd={() => { setDragging(""); setDropTarget(null); }}
                        onDrop={(event) => {
                            const box = event.currentTarget.getBoundingClientRect();
                            drop(event, index + (event.clientY > box.top + box.height / 2 ? 1 : 0), sectionOf(track));
                        }}>
                        <label className="studio-check"><input type="checkbox" aria-label={"Select " + track.title}
                            checked={selected.includes(track.id)} onChange={(e) => setSelection((previous) => e.target.checked
                                ? [...previous, track.id] : previous.filter((id) => id !== track.id))} /></label>
                        <span className="studio-index" title="Drag to reorder">{String(index + 1).padStart(2, "0")}</span>
                        <TrackCredit track={track} />
                        <TrackDuration track={track} />
                        {repeated && <small className="studio-repeat">Repeat</small>}
                        <div className="studio-buttons">
                            <button aria-label={"Audition " + track.title} aria-pressed={auditionId === track.id}
                                onClick={() => audition(track.id)} title="Select for audition">◎</button>
                            <button disabled={!index} aria-label={"Move " + track.title + " up"} onClick={() => change(moveSelectionBy(sequence, [track.id], -1))}>↑</button>
                            <button disabled={index === tracks.length - 1} aria-label={"Move " + track.title + " down"} onClick={() => change(moveSelectionBy(sequence, [track.id], 1))}>↓</button>
                            <button aria-label={"Edit " + track.title} aria-expanded={open} onClick={() => setEditing(open ? "" : track.id)}>•••</button>
                        </div>
                    </div>
                    {open && <form className="studio-editor studio-track-editor" onSubmit={(event) => {
                        event.preventDefault();
                        const data = new FormData(event.currentTarget);
                        const note = String(data.get("note")).trim();
                        const section = String(data.get("section")).trim();
                        const value = String(data.get("duration") ?? "").trim();
                        const duration = value ? Math.round(Number(value) * 1000) : undefined;
                        change({ ...sequence, tracks: tracks.map((row) => row.id === track.id
                            ? { ...row, note, section, ...(!row.uri ? { durationMs: duration } : {}) } : row) });
                        setEditing("");
                    }}>
                        <label>Section<input name="section" aria-label="Track section" defaultValue={sectionOf(track)} maxLength={80} placeholder="e.g. Midnight" /></label>
                        <label>Transition note<input name="note" aria-label="Section or note" defaultValue={track.note} maxLength={240} placeholder="Section or transition note" /></label>
                        {!track.uri && <label>Duration (seconds)<input name="duration" type="number" min="1" max="86400"
                            step="1" defaultValue={track.durationMs ? Math.round(track.durationMs / 1000) : ""} /></label>}
                        <div className="studio-actions">
                            <button className="studio-accent">Save note</button>
                            <button type="button" onClick={() => { change(transfer(sequence, track, "candidates")); setEditing(""); }}>Hold as candidate</button>
                            <button type="button" onClick={() => { change({ ...sequence, tracks: tracks.filter((row) => row.id !== track.id) }); setEditing(""); }}>Remove</button>
                            <button type="button" onClick={() => setEditing("")}>Cancel</button>
                        </div>
                    </form>}
                </li>;
            })}
        </ol>
        <div className="studio-end-drop" onDragOver={(event) => { if (acceptsDrop(event)) event.preventDefault(); }}
            onDrop={(event) => drop(event, tracks.length, sectionOf(tracks.at(-1)))}>＋ Drop track here to append</div>
    </>;
}
