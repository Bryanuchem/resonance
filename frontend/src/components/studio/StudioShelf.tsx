import { useState } from "react";

import {
    createTrack, insertTrack, trackKey, transfer, type PlaylistDraft, type PlaylistTrack, type Sequence,
} from "../../utils/playlist";
import { DraftComparison } from "./DraftComparison";
import { SpotifyBrowser } from "./SpotifyBrowser";
import { TrackCredit, candidateDragType } from "./TrackSequence";
import { TrackDuration } from "./StudioVisuals";

interface Props {
    draft: PlaylistDraft;
    drafts: PlaylistDraft[];
    start: (draft: PlaylistDraft, message?: string) => void;
    change: (next: Sequence) => void;
    compare: boolean;
}

export function StudioShelf({ draft, drafts, start, change, compare }: Props) {
    const live = draft.source === "spotify";
    const [tab, select] = useState(compare ? "Compare" : live ? "Spotify" : "Candidates");
    const [query, setQuery] = useState("");
    const [position, setPosition] = useState("end");
    const sequence = draft.current;
    const { tracks, candidates } = sequence;
    const insertIndex = position === "start" ? 0 : position === "end" ? tracks.length
        : tracks.findIndex((track) => track.id === position);
    const filtered = candidates.filter((track) =>
        (track.title + " " + track.artist + " " + track.note).toLowerCase().includes(query.trim().toLowerCase()));

    function add(track: PlaylistTrack, hold = false) {
        const repeated = [...tracks, ...candidates].some((row) => row.id !== track.id && trackKey(row) === trackKey(track));
        if (repeated && !window.confirm("“" + track.title + "” is already in this draft. Add again?")) return false;
        change(hold ? transfer(sequence, track, "candidates")
            : insertTrack(sequence, track, insertIndex < 0 ? tracks.length : insertIndex));
        return true;
    }

    return <section className="studio-panel studio-shelf">
        <div className="studio-tabs" role="group" aria-label="Studio tools">
            {["Candidates", "Spotify", "Compare"].map((name) => <button key={name} aria-label={name} aria-pressed={tab === name}
                onClick={() => select(name)}>{name}{name === "Candidates" ? <span>{candidates.length}</span> : null}</button>)}
        </div>
        {tab === "Spotify" && <SpotifyBrowser live={live} add={add} start={start} />}
        {tab === "Compare" && <DraftComparison draft={draft} drafts={drafts} change={change} />}
        {tab === "Candidates" && <>
            <div className="studio-shelf-title"><span className="studio-eyebrow">IDEAS & ALTERNATES</span><h3>Candidate shelf</h3>
                <p className="studio-hint">Drag candidates into the sequence, or choose exactly where to add them.</p></div>
            <input aria-label="Search candidates" type="search" placeholder="Search candidates…" value={query} onChange={(e) => setQuery(e.target.value)} />
            <label className="studio-insertion">Insert at
                <select aria-label="Insert candidates at" value={insertIndex < 0 ? "end" : position} onChange={(e) => setPosition(e.target.value)}>
                    <option value="start">Beginning</option><option value="end">End of sequence</option>
                    {tracks.map((track, index) => <option key={track.id} value={track.id}>Before {index + 1}. {track.title}</option>)}
                </select>
            </label>
            <ul className="studio-list studio-candidates">
                {filtered.map((track) => <li key={track.id} draggable onDragStart={(e) => {
                    e.dataTransfer.setData(candidateDragType, track.id);
                    e.dataTransfer.effectAllowed = "move";
                }}>
                    <TrackCredit track={track} /><TrackDuration track={track} />
                    <button aria-label={"Add " + track.title} onClick={() => add(track)}>＋</button>
                    <button aria-label={"Remove candidate " + track.title} onClick={() => change({
                        ...sequence, candidates: candidates.filter((row) => row.id !== track.id),
                    })}>×</button>
                </li>)}
            </ul>
            {!filtered.length && <p className="studio-hint">{candidates.length ? "No matching candidates." : "Your holding area is empty."}</p>}
            {live ? <p className="studio-hint">Hold tracks from Spotify search or the sequence to build this shelf.</p> :
                <form className="studio-editor studio-new-track" onSubmit={(event) => {
                    event.preventDefault();
                    const submitter = (event.nativeEvent as SubmitEvent).submitter;
                    const data = new FormData(event.currentTarget);
                    const title = String(data.get("title")).trim();
                    const artist = String(data.get("artist")).trim();
                    const seconds = String(data.get("duration") ?? "").trim();
                    if (!title || !artist) return;
                    const hold = submitter?.getAttribute("value") === "hold";
                    const track = { ...createTrack(title, artist), ...(seconds ? { durationMs: Math.round(Number(seconds) * 1000) } : {}) };
                    if (add(track, hold)) event.currentTarget.reset();
                }}>
                    <span className="studio-eyebrow">ADD YOUR OWN</span><h3>Add a track</h3>
                    <input required pattern=".*\S.*" maxLength={160} name="title" aria-label="Track title" placeholder="Track title" />
                    <input required pattern=".*\S.*" maxLength={160} name="artist" aria-label="Artist" placeholder="Artist" />
                    <input type="number" min="1" max="86400" name="duration" aria-label="Track duration in seconds" placeholder="Duration in seconds (optional)" />
                    <div className="studio-actions"><button className="studio-accent">Add to sequence</button><button value="hold">Hold for later</button></div>
                </form>}
        </>}
    </section>;
}
