import { useEffect, useRef, useState } from "react";

import type { MusicItem } from "../../api/music";
import { spotifyLoginUrl } from "../../api/spotify";
import { importPlaylist, isSpotifyTrack, spotifyTrack } from "../../api/studioSpotify";
import { useMusicPage } from "../../hooks/useMusicPage";
import { useSpotifyConnection } from "../../hooks/useSpotifyConnection";
import { createDraft, durationLabel, type PlaylistDraft, type PlaylistTrack } from "../../utils/playlist";

interface Props {
    start: (draft: PlaylistDraft, message?: string) => void;
    add: (track: PlaylistTrack, hold?: boolean) => void;
    live: boolean;
}

export function SpotifyBrowser({ start, add, live }: Props) {
    const { connection, notice } = useSpotifyConnection();
    const [source, setSource] = useState<"search" | "liked" | "playlists">("search");
    const [query, setQuery] = useState("");
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState("");
    const request = useRef<AbortController | null>(null);
    const music = useMusicPage(Boolean(connection?.connected), source, "track", query);

    useEffect(() => () => request.current?.abort(), []);

    function choose(item: MusicItem, hold = false) {
        const track = spotifyTrack(item);
        if (!track) return;
        if (live) add(track, hold);
        else {
            const draft = createDraft("New mix", "spotify", hold ? [] : [track]);
            if (hold) draft.current.candidates = [track];
            start(draft);
        }
    }

    async function load(playlist: MusicItem) {
        if (!playlist.uri) return;
        const controller = new AbortController();
        request.current = controller;
        setBusy(true);
        setMessage("Reading playlist…");
        try {
            const { tracks, skipped } = await importPlaylist(
                playlist.uri, controller.signal, (count) => setMessage(`Read ${count} tracks…`),
            );
            if (controller.signal.aborted) return;
            if (!tracks.length) {
                setMessage(`No playable tracks. Skipped ${skipped} unavailable items.`);
                return;
            }
            start(
                createDraft(playlist.title, "spotify", tracks),
                `Tracks imported · ${tracks.length}. Unavailable items skipped · ${skipped}.`,
            );
        } catch (error) {
            if (!controller.signal.aborted) {
                setMessage(error instanceof Error ? error.message : "Could not import playlist.");
            }
        } finally {
            if (!controller.signal.aborted) setBusy(false);
        }
    }

    if (notice) return <p role="alert">{notice}</p>;
    if (!connection) return <p role="status">Checking Spotify…</p>;
    if (!connection.connected) return (
        <div className="studio-info">
            <h3>Bring in your music</h3>
            <p>Search tracks, browse your likes or start from an existing playlist.</p>
            {connection.configured ? (
                <a href={spotifyLoginUrl} target="_blank" rel="noreferrer">Connect Spotify ↗</a>
            ) : <p>Set up Spotify in the Listening Room to use this source.</p>}
            {connection.configured && <p>Reopen this tab after connecting.</p>}
        </div>
    );

    return (
        <>
            {!live && (
                <a className="studio-source" href="https://open.spotify.com/" target="_blank" rel="noreferrer">
                    <img src="/spotify-white.png" alt="Open Spotify" />
                </a>
            )}
            <p className="studio-hint">
                {live
                    ? "Add tracks to the sequence or import a playlist as a new draft."
                    : "Choose a track or playlist to start a separate Spotify draft."}
                {" "}Spotify drafts last until you leave this page.
            </p>
            <div className="studio-actions">
                <select
                    aria-label="Spotify source"
                    value={source}
                    disabled={busy}
                    onChange={(event) => {
                        setSource(event.target.value as typeof source);
                        setMessage("");
                        music.reset();
                    }}
                >
                    <option value="search">Search</option>
                    <option value="liked">Liked tracks</option>
                    <option value="playlists">Playlists</option>
                </select>
                {source === "search" && (
                    <input
                        type="search"
                        value={query}
                        aria-label="Search Spotify"
                        placeholder="Song or artist"
                        onChange={(event) => {
                            music.reset();
                            setQuery(event.target.value);
                        }}
                    />
                )}
            </div>
            {music.loading && <p role="status">Loading Spotify…</p>}
            {music.error && <p role="alert">{music.error}</p>}
            {message && <p role="status">{message}</p>}
            {busy && (
                <button onClick={() => {
                    request.current?.abort();
                    setBusy(false);
                    setMessage("Import cancelled.");
                }}>Cancel import</button>
            )}
            {music.page?.items.length === 0 && !music.loading && <p>No matches found.</p>}
            <ul className="studio-list">
                {music.page?.items.map((item, index) => (
                    <li key={index}>
                        {item.artwork_url && item.url && <a href={item.url} target="_blank" rel="noreferrer" aria-label={"View " + item.title + " on Spotify"}><img alt="" src={item.artwork_url} /></a>}
                        <div className="studio-credit">
                            {item.url ? (
                                <a href={item.url} target="_blank" rel="noreferrer">{item.title}</a>
                            ) : item.title}
                            <small>{item.subtitle}{item.duration_ms ? " · " + durationLabel(item.duration_ms) : ""}</small>
                        </div>
                        {item.kind === "playlist" ? (
                            <button disabled={busy || !item.uri} onClick={() => void load(item)}>
                                Import
                            </button>
                        ) : (
                            <>
                                <button disabled={busy || !isSpotifyTrack(item)} onClick={() => choose(item)}>
                                    {!isSpotifyTrack(item) ? "Unavailable" : live ? "Add" : "Start draft"}
                                </button>
                                {isSpotifyTrack(item) && <button disabled={busy} aria-label={"Hold " + item.title}
                                    onClick={() => choose(item, true)}>Hold</button>}
                            </>
                        )}
                    </li>
                ))}
            </ul>
            {music.page?.next_offset != null && (
                <button disabled={music.loading || busy} onClick={music.more}>More results</button>
            )}
        </>
    );
}
