import { useState } from "react";

import {
    createTrack, trackKey, transfer, type PlaylistDraft, type PlaylistTrack, type Sequence,
} from "../../utils/playlist";
import { DraftComparison } from "./DraftComparison";
import { SpotifyBrowser } from "./SpotifyBrowser";
import { TrackCredit } from "./TrackSequence";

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
    const sequence = draft.current;
    const { tracks, candidates } = sequence;

    function add(track: PlaylistTrack, hold = false) {
        const repeated = [...tracks, ...candidates].some((row) =>
            row.id !== track.id && trackKey(row) === trackKey(track),
        );
        if (repeated && !window.confirm(`“${track.title}” is already in this draft. Add again?`)) {
            return false;
        }
        change(transfer(sequence, track, hold ? "candidates" : "tracks"));
        return true;
    }

    return (
        <section className="studio-panel studio-shelf">
            <div className="studio-tabs" role="group" aria-label="Studio tools">
                {["Candidates", "Spotify", "Compare"].map((name) => (
                    <button
                        key={name}
                        aria-pressed={tab === name}
                        onClick={() => select(name)}
                    >{name}</button>
                ))}
            </div>
            {tab === "Spotify" && <SpotifyBrowser live={live} add={add} start={start} />}
            {tab === "Compare" && <DraftComparison draft={draft} drafts={drafts} change={change} />}
            {tab === "Candidates" && (
                <>
                    <h3>Holding area</h3>
                    <p className="studio-hint">Keep ideas here until you find their place.</p>
                    <ul className="studio-list">
                        {candidates.map((track) => (
                            <li key={track.id}>
                                <TrackCredit track={track} />
                                <button aria-label={`Add ${track.title}`} onClick={() => add(track)}>
                                    + Add
                                </button>
                                <button
                                    aria-label={`Remove candidate ${track.title}`}
                                    onClick={() => change({
                                        ...sequence,
                                        candidates: candidates.filter((row) => row !== track),
                                    })}
                                >×</button>
                            </li>
                        ))}
                    </ul>
                    {live ? (
                        <p>Use ••• on a track to move it here.</p>
                    ) : (
                        <form
                            className="studio-editor"
                            onSubmit={(event) => {
                                event.preventDefault();
                                const submitter = (event.nativeEvent as SubmitEvent).submitter;
                                const data = new FormData(event.currentTarget);
                                const title = String(data.get("title")).trim();
                                const artist = String(data.get("artist")).trim();
                                if (!title || !artist) return;
                                const hold = submitter?.getAttribute("value") === "hold";
                                if (add(createTrack(title, artist), hold)) event.currentTarget.reset();
                            }}
                        >
                            <h3>Add a track</h3>
                            <input
                                required pattern=".*\S.*" maxLength={160}
                                name="title" aria-label="Track title" placeholder="Track title"
                            />
                            <input
                                required pattern=".*\S.*" maxLength={160}
                                name="artist" aria-label="Artist" placeholder="Artist"
                            />
                            <div className="studio-actions">
                                <button className="studio-accent">Add to sequence</button>
                                <button value="hold">Hold for later</button>
                            </div>
                        </form>
                    )}
                </>
            )}
        </section>
    );
}
