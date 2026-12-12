import { useState } from "react";

import { playSelection } from "../../api/music";
import { reorder, trackKey, transfer, type PlaylistTrack, type Sequence } from "../../utils/playlist";

export function TrackCredit({ track }: { track: PlaylistTrack }) {
    const link = track.uri?.replace("spotify:track:", "https://open.spotify.com/track/");
    return (
        <>
            {track.artwork && <img alt="" src={track.artwork} />}
            <div className="studio-credit">
                {link ? <a href={link} target="_blank" rel="noreferrer">{track.title}</a>
                    : <strong>{track.title}</strong>}
                <small>{track.artist}</small>
                {track.note && <em>{track.note}</em>}
            </div>
        </>
    );
}

interface Props {
    sequence: Sequence;
    change: (next: Sequence) => void;
    notify: (message: string) => void;
}

export function TrackSequence({ sequence, change, notify }: Props) {
    const [editing, setEditing] = useState("");
    const [dragging, setDragging] = useState("");
    const [playing, setPlaying] = useState(false);
    const { tracks } = sequence;
    const seen = new Set<string>();

    async function audition(track: PlaylistTrack) {
        if (!track.uri) return;
        setPlaying(true);
        try {
            await playSelection(track.uri);
            notify(`Requested “${track.title}” on your active Spotify device.`);
        } catch (error) {
            notify(error instanceof Error ? error.message : "Playback failed.");
        } finally {
            setPlaying(false);
        }
    }

    if (!tracks.length) return (
        <div className="studio-info">
            <h3>Choose an opener</h3>
            <p>Add a track or bring a candidate into the sequence.</p>
        </div>
    );

    return (
        <ol className="studio-list studio-sequence" aria-label="Track sequence">
            {tracks.map((track, index) => {
                const key = trackKey(track);
                const repeated = seen.has(key);
                seen.add(key);
                const open = editing === track.id;
                return (
                    <li
                        key={track.id}
                        draggable={!open}
                        className={dragging === track.id ? "is-dragging" : ""}
                        onDragStart={(event) => {
                            event.dataTransfer.setData("text/plain", track.id);
                            setDragging(track.id);
                        }}
                        onDragOver={(event) => {
                            if (dragging) event.preventDefault();
                        }}
                        onDragEnd={() => setDragging("")}
                        onDrop={(event) => {
                            event.preventDefault();
                            const from = tracks.findIndex(({ id }) => id === dragging);
                            change(reorder(sequence, from, index));
                            setDragging("");
                        }}
                    >
                        <span className="studio-index" title="Drag to reorder">
                            {String(index + 1).padStart(2, "0")}
                        </span>
                        <TrackCredit track={track} />
                        {repeated && <small className="studio-repeat">Repeat</small>}
                        <div className="studio-buttons">
                            {track.uri && (
                                <button
                                    aria-label={`Play ${track.title} on Spotify`}
                                    disabled={playing}
                                    onClick={() => void audition(track)}
                                >▶</button>
                            )}
                            <button
                                disabled={!index}
                                aria-label={`Move ${track.title} up`}
                                onClick={() => change(reorder(sequence, index, index - 1))}
                            >↑</button>
                            <button
                                disabled={index === tracks.length - 1}
                                aria-label={`Move ${track.title} down`}
                                onClick={() => change(reorder(sequence, index, index + 1))}
                            >↓</button>
                            <button
                                aria-label={`Edit ${track.title}`}
                                aria-expanded={open}
                                onClick={() => setEditing(open ? "" : track.id)}
                            >•••</button>
                        </div>
                        {open && (
                            <form
                                className="studio-editor"
                                onSubmit={(event) => {
                                    event.preventDefault();
                                    const data = new FormData(event.currentTarget);
                                    const note = String(data.get("note")).trim();
                                    change({
                                        ...sequence,
                                        tracks: tracks.map((row) =>
                                            row.id === track.id ? { ...row, note } : row,
                                        ),
                                    });
                                    setEditing("");
                                }}
                            >
                                <input
                                    name="note"
                                    aria-label="Section or note"
                                    defaultValue={track.note}
                                    maxLength={240}
                                    placeholder="Section or transition note"
                                />
                                <div className="studio-actions">
                                    <button className="studio-accent">Save note</button>
                                    <button type="button" onClick={() => {
                                        change(transfer(sequence, track, "candidates"));
                                        setEditing("");
                                    }}>Hold as candidate</button>
                                    <button type="button" onClick={() => {
                                        change({ ...sequence, tracks: tracks.filter((row) => row !== track) });
                                        setEditing("");
                                    }}>Remove</button>
                                </div>
                            </form>
                        )}
                    </li>
                );
            })}
        </ol>
    );
}
