import { useRef, useState } from "react";

import { PublishPlaylist } from "../components/PublishPlaylist";
import { AuditionPanel } from "../components/studio/AuditionPanel";
import { CoverArt, SequenceMap } from "../components/studio/StudioVisuals";
import { StudioShelf } from "../components/studio/StudioShelf";
import { TrackSequence } from "../components/studio/TrackSequence";
import { usePlaylistStudio } from "../hooks/usePlaylistStudio";
import {
    createDraft, duplicateCount, duplicateDraft, timingLabel, versionDetail, type PlaylistDraft,
} from "../utils/playlist";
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
    const [namingVersion, setNamingVersion] = useState(false);
    const [auditionId, setAuditionId] = useState<string>();
    const inspectedId = tracks.some((track) => track.id === auditionId) ? auditionId : tracks[0]?.id;

    function inspectFromSequence(id: string) {
        setAuditionId(id);
        if (window.matchMedia("(max-height: 30rem)").matches) {
            window.requestAnimationFrame(() => document.getElementById("studio-audition")?.scrollIntoView({ block: "end" }));
        }
    }
    function reset() {
        rename(false); compare(""); notify(""); setNamingVersion(false); setAuditionId(undefined);
    }
    function start(next: PlaylistDraft, message = "") {
        reset(); studio.add(next); notify(message);
    }
    async function load(file: File) {
        try { start(importDraft(await file.text()), "Imported a separate local draft."); }
        catch { notify("Choose a local JSON draft exported from Playlist Studio."); }
    }

    return <div className="room-content studio">
        <header className="room-heading">
            <div><span className="studio-eyebrow">RESONANCE / THE CREATIVE ROOM</span><h1>Playlist Studio</h1>
                <p className="studio-intro">Arrange the sequence. Explore alternatives. Keep the versions that work.</p></div>
            <div className="studio-actions">
                <button onClick={() => file.current?.click()}>Import JSON</button>
                <input type="file" ref={file} hidden accept=".json,application/json" onChange={({ target }) => {
                    if (target.files?.[0]) void load(target.files[0]); target.value = "";
                }} />
                <button className="studio-accent" aria-label="+ New draft" onClick={() => {
                    start(createDraft("Draft " + (drafts.length + 1))); rename(true);
                }}>＋ New draft</button>
            </div>
        </header>
        <section className="studio-library" aria-label="Draft library">
            <div className="studio-library-heading"><div><span className="studio-eyebrow">YOUR COLLECTION</span><h3>Draft library</h3></div>
                <span className="studio-hint">{drafts.length} {drafts.length === 1 ? "draft" : "drafts"}</span></div>
            <div className="studio-library-grid">{drafts.map((entry) => <div key={entry.id}
                className={"studio-library-card" + (entry.id === draft.id ? " is-active" : "")}>
                <CoverArt sequence={entry.current} live={entry.source === "spotify"} />
                <button className="studio-library-select" aria-pressed={entry.id === draft.id}
                    aria-label={"Open draft " + entry.current.name} onClick={() => { reset(); studio.select(entry.id); }}>
                    <strong>{entry.current.name}</strong>
                    <small>{entry.current.tracks.length} tracks · {entry.versions.length} {entry.versions.length === 1 ? "version" : "versions"}</small>
                    <span>{entry.source === "spotify" ? "Spotify · session only" : entry.demo ? "Fictional demo" : "Saved locally"}</span>
                </button>
            </div>)}</div>
        </section>
        {studio.error && <p role="alert">{studio.error}</p>}
        {message && <p role="status">{message}</p>}
        {drafts.some((entry) => entry.source === "spotify") && <div className="studio-notice">
            <strong>Spotify drafts are session-only.</strong> Leaving or refreshing this page discards them. Publish a reviewed private copy before leaving.
        </div>}
        <div className="studio-hero">
            <CoverArt sequence={draft.current} live={live} />
            <div className="studio-hero-info">
                <span className="studio-eyebrow">{draft.demo ? "FICTIONAL DEMO · " : ""}{live ? "SPOTIFY · SESSION ONLY" : studio.error ? "UNSAVED" : "SAVED LOCALLY"}</span>
                {renaming ? <form className="studio-actions" onSubmit={(event) => {
                    event.preventDefault(); const data = new FormData(event.currentTarget);
                    const next = String(data.get("name")).trim();
                    if (next && next !== name) studio.change({ ...draft.current, name: next });
                    rename(false);
                }}><input autoFocus required name="name" maxLength={100} aria-label="Draft name" defaultValue={name}
                    onFocus={(event) => event.target.select()} onKeyDown={(event) => { if (event.key === "Escape") rename(false); }} />
                    <button>Save</button><button type="button" onClick={() => rename(false)}>Cancel</button>
                </form> : <h2><button aria-label={"Rename " + name} onClick={() => rename(true)}>{name} <span aria-hidden="true">✎</span></button></h2>}
                <div className="studio-metrics">
                    <div><strong>{tracks.length}</strong><span>Tracks</span></div>
                    <div><strong>{timingLabel(tracks)}</strong><span>Duration</span></div>
                    <div><strong>{candidates.length}</strong><span>Candidates</span></div>
                    <div><strong>{draft.versions.length}</strong><span>Versions</span></div>
                </div>
                {duplicates > 0 && <small className="studio-hint">{duplicates} repeated {duplicates === 1 ? "track" : "tracks"} in this sequence</small>}
                {draft.versions.length > 0 && <small className="studio-hint">Last saved version: {versionDetail(draft, draft.versions.length - 1).label}</small>}
            </div>
            <div className="studio-hero-actions">
                <div className="studio-actions">
                    <button aria-label="Undo" onClick={studio.undo} disabled={!active.past.length}>↶ Undo</button>
                    <button aria-label="Redo" onClick={studio.redo} disabled={!active.future.length}>↷ Redo</button>
                </div>
                <button className="studio-accent" aria-expanded={namingVersion} onClick={() => setNamingVersion(!namingVersion)}>Save version</button>
                {namingVersion && <form className="studio-version-form" onSubmit={(event) => {
                    event.preventDefault(); const data = new FormData(event.currentTarget);
                    const label = String(data.get("label")).trim() || "Version " + (draft.versions.length + 1);
                    studio.saveVersion(label); compare(draft.id); notify("Saved “" + label + "”."); setNamingVersion(false);
                }}><label>Version name<input autoFocus name="label" aria-label="Version name" maxLength={100} defaultValue={"Version " + (draft.versions.length + 1)} /></label>
                    <div className="studio-actions"><button className="studio-accent">Save named version</button><button type="button" onClick={() => setNamingVersion(false)}>Cancel</button></div>
                </form>}
                <button onClick={() => start(duplicateDraft(draft), "Created a separate copy of this draft.")}>Duplicate draft</button>
                {!live && <button onClick={() => downloadDraft(draft)}>Export JSON</button>}
                <button className="studio-delete" onClick={() => {
                    if (window.confirm("Delete “" + name + "” and all its versions?")) { reset(); studio.remove(); }
                }}>Delete draft</button>
            </div>
        </div>
        <div className="studio-workspace">
            <section className="studio-panel studio-sequencer">
                <div className="studio-line">
                    <div><span className="studio-eyebrow">THE ARRANGEMENT</span><h3>Track sequence</h3></div>
                    {live && <>
                        <a className="studio-source" href="https://open.spotify.com/" target="_blank" rel="noreferrer"><img src="/spotify-white.png" alt="Open Spotify" /></a>
                        <PublishPlaylist key={draft.id} name={name} uris={tracks.map((track) => track.uri ?? "")}
                            titles={tracks.map((track) => track.title)} disabled={!tracks.length || tracks.some((track) => !track.uri)} />
                    </>}
                </div>
                <SequenceMap sequence={draft.current} />
                <TrackSequence key={draft.id} sequence={draft.current} change={studio.change} audition={inspectFromSequence} auditionId={inspectedId} />
            </section>
            <StudioShelf key={draft.id + "-" + draft.versions.length} draft={draft} drafts={drafts} start={start}
                change={studio.change} compare={compareId === draft.id} />
        </div>
        <AuditionPanel key={draft.id} tracks={tracks} selectedId={inspectedId} select={setAuditionId} />
    </div>;
}
