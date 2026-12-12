import { useRef, useState } from "react";

import { PublishPlaylist } from "../components/PublishPlaylist";
import { StudioShelf } from "../components/studio/StudioShelf";
import { TrackSequence } from "../components/studio/TrackSequence";
import { usePlaylistStudio } from "../hooks/usePlaylistStudio";
import { createDraft, duplicateCount, type PlaylistDraft } from "../utils/playlist";
import { downloadDraft, importDraft } from "../utils/playlistStorage";

import "./playlistStudio.css";

export function PlaylistStudioPage() {
    const studio = usePlaylistStudio();
    const { active, drafts } = studio;
    const { draft } = active;
    const { name, tracks, candidates } = draft.current;
    const duplicates = duplicateCount(tracks);
    const live = draft.source === "spotify";
    const file = useRef<HTMLInputElement>(null);
    const [message, notify] = useState("");
    const [compareId, compare] = useState("");
    const [renaming, rename] = useState(false);

    function reset() {
        rename(false);
        compare("");
        notify("");
    }

    function start(next: PlaylistDraft, message = "") {
        reset();
        studio.add(next);
        notify(message);
    }

    async function load(file: File) {
        try {
            start(importDraft(await file.text()), "Imported a separate local draft.");
        } catch {
            notify("Choose a local JSON draft exported from Playlist Studio.");
        }
    }

    return (
        <div className="room-content studio">
            <header className="room-heading">
                <h1>Playlist Studio</h1>
                <div className="studio-actions">
                    <button onClick={() => file.current?.click()}>Import JSON</button>
                    <input
                        type="file"
                        ref={file}
                        hidden
                        accept=".json,application/json"
                        onChange={({ target }) => {
                            if (target.files?.[0]) void load(target.files[0]);
                            target.value = "";
                        }}
                    />
                    <button className="studio-accent" onClick={() => {
                        start(createDraft(`Draft ${drafts.length + 1}`));
                        rename(true);
                    }}>+ New draft</button>
                </div>
            </header>

            <div className="studio-toolbar">
                <div className="studio-actions">
                    <select
                        aria-label="Active draft"
                        value={draft.id}
                        onChange={(event) => {
                            reset();
                            studio.select(event.target.value);
                        }}
                    >
                        {drafts.map(({ id, source, current }, index) => (
                            <option key={id} value={id}>
                                {index + 1} · {current.name}{source === "spotify" ? " (Spotify)" : ""}
                            </option>
                        ))}
                    </select>
                    <button onClick={studio.undo} disabled={!active.past.length}>Undo</button>
                    <button onClick={studio.redo} disabled={!active.future.length}>Redo</button>
                </div>
                <div className="studio-actions">
                    <button onClick={() => {
                        studio.saveVersion();
                        compare(draft.id);
                        notify(`Saved version ${draft.versions.length + 1}.`);
                    }}>Save version</button>
                    {!live && <button onClick={() => downloadDraft(draft)}>Export JSON</button>}
                    <button onClick={() => {
                        if (window.confirm(`Delete “${name}” and all its versions?`)) {
                            reset();
                            studio.remove();
                        }
                    }}>Delete draft</button>
                </div>
            </div>
            {studio.error && <p role="alert">{studio.error}</p>}
            {message && <p role="status">{message}</p>}

            <div className="studio-workspace">
                <section className="studio-panel">
                    <div className="studio-label">
                        <div className="studio-tape" aria-hidden="true"><i /><i /></div>
                        <div>
                            <small>
                                {draft.demo && "Fictional demo · "}
                                {live ? "This session only" : studio.error ? "Unsaved" : "Saved locally"}
                            </small>
                            {renaming ? (
                                <form className="studio-actions" onSubmit={(event) => {
                                    event.preventDefault();
                                    const data = new FormData(event.currentTarget);
                                    const next = String(data.get("name")).trim();
                                    if (next && next !== name) studio.change({ ...draft.current, name: next });
                                    rename(false);
                                }}>
                                    <input
                                        autoFocus required name="name" maxLength={100}
                                        aria-label="Draft name" defaultValue={name}
                                        onFocus={(event) => event.target.select()}
                                        onKeyDown={(event) => {
                                            if (event.key === "Escape") rename(false);
                                        }}
                                    />
                                    <button>Save</button>
                                </form>
                            ) : (
                                <h2>
                                    <button aria-label={`Rename ${name}`} onClick={() => rename(true)}>
                                        {name} <span aria-hidden="true">✎</span>
                                    </button>
                                </h2>
                            )}
                            <p>{tracks.length} tracks · {candidates.length} candidates
                                {duplicates > 0 && ` · ${duplicates} repeated`}
                            </p>
                        </div>
                    </div>
                    <div className="studio-line">
                        {live ? (
                            <a className="studio-source" href="https://open.spotify.com/" target="_blank" rel="noreferrer">
                                <img src="/spotify-white.png" alt="Open Spotify" />
                            </a>
                        ) : <h3>Sequence</h3>}
                        {live ? (
                            <PublishPlaylist
                                key={draft.id}
                                name={name}
                                uris={tracks.map((track) => track.uri ?? "")}
                                titles={tracks.map((track) => track.title)}
                                disabled={!tracks.length || tracks.some((track) => !track.uri)}
                            />
                        ) : <small>Drag to reorder</small>}
                    </div>
                    <TrackSequence
                        key={draft.id}
                        sequence={draft.current}
                        change={studio.change}
                        notify={notify}
                    />
                </section>
                <StudioShelf
                    key={`${draft.id}-${draft.versions.length}`}
                    draft={draft}
                    drafts={drafts}
                    start={start}
                    change={studio.change}
                    compare={compareId === draft.id}
                />
            </div>
        </div>
    );
}
