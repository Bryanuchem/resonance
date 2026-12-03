import { useEffect, useState } from "react";

import type { NowPlaying, Track } from "../api/listeningRoom";
import {
    fetchDevices, fetchQueue, playSelection, setTrackSaved, transferToDevice,
    type MusicItem, type MusicSource, type SearchKind,
} from "../api/music";
import { spotifyLoginUrl } from "../api/spotify";
import { useMusicPage } from "../hooks/useMusicPage";
import { useSpotifyList } from "../hooks/useSpotifyList";
import { readPreference, savePreference } from "../utils/preferences";

import { AlbumArtwork } from "./AlbumArtwork";

import "./musicDrawer.css";

const sources = [
    { id: "search", label: "Search" },
    { id: "playlists", label: "Playlists" },
    { id: "liked", label: "Liked tracks" },
    { id: "recent", label: "Recently played" },
    { id: "queue", label: "Queue" },
    { id: "devices", label: "Devices" },
] as const;
type DrawerSource = MusicSource | "queue" | "devices";

const demoChoices: Track[] = [
    { title: "After the Rain", artist: "The Lantern Hours", album: "Blue Windows", artwork_url: null, spotify_url: null },
    { title: "Night Ferry", artist: "Morrowfield", album: "Tidal Maps", artwork_url: null, spotify_url: null },
    { title: "Open Window", artist: "June Static", album: "Rooms in Colour", artwork_url: null, spotify_url: null },
];

interface MusicDrawerProps {
    playback: NowPlaying | null;
    connected: boolean;
    demo: boolean;
    canControl: boolean;
    canUseLibrary: boolean;
    libraryChanges: ReadonlyMap<string, boolean>;
    onSavedChange: (uri: string, saved: boolean) => void;
    dj: boolean;
    onDjChange: (enabled: boolean) => void;
    onUpdate: () => void;
    onAdd: (uri: string) => Promise<boolean>;
    onDemoTrack: (track: Track) => void;
}

export function MusicDrawer({
    playback, connected, demo, canControl, canUseLibrary, libraryChanges, onSavedChange,
    dj, onDjChange, onUpdate, onAdd, onDemoTrack,
}: MusicDrawerProps) {
    const [open, setOpen] = useState(() => readPreference("resonance.music-drawer") === "open");
    const [selectedSource, setSource] = useState<DrawerSource>("search");
    const [kind, setKind] = useState<SearchKind>("track");
    const [query, setQuery] = useState("");
    const [revision, setRevision] = useState(0);
    const [busy, setBusy] = useState(false);
    const [feedback, setFeedback] = useState("");
    const [removedTrack, setRemovedTrack] = useState<{ uri: string; title: string } | null>(null);
    const live = open && connected && !demo;
    const source = dj && selectedSource === "queue" ? "search" : selectedSource;
    const browse = source !== "queue" && source !== "devices";
    const music = useMusicPage(live && browse, browse ? source : "search", kind, query);
    const resetMusic = music.reset;
    const visibleItems = music.page?.items.filter(
        ({ uri }) => source !== "liked" || !uri || libraryChanges.get(uri) !== false,
    );
    const devices = useSpotifyList(live && source === "devices", fetchDevices, revision);
    const queue = useSpotifyList(live && source === "queue", fetchQueue, revision);
    const restricted = playback?.device?.is_restricted === true;

    useEffect(() => {
        if (source === "liked" && libraryChanges.size) resetMusic();
    }, [source, libraryChanges, resetMusic]);

    function toggle() {
        savePreference("resonance.music-drawer", open ? "closed" : "open");
        setOpen(!open);
    }

    function chooseSource(next: DrawerSource) {
        music.reset();
        setFeedback("");
        setSource(next);
    }

    async function run(action: () => Promise<void>, message: string) {
        setBusy(true);
        setFeedback("");
        try {
            await action();
            setFeedback(message);
            setRevision((previous) => previous + 1);
            onUpdate();
        } catch (error) {
            setFeedback(error instanceof Error ? error.message : "Spotify is unavailable.");
        } finally {
            setBusy(false);
        }
    }

    async function changeLikedTrack(track: { uri: string; title: string }, saved: boolean) {
        setBusy(true);
        setFeedback("");
        try {
            await setTrackSaved(track.uri, saved);
            onSavedChange(track.uri, saved);
            setRemovedTrack(saved ? null : track);
            setFeedback(saved ? `Restored “${track.title}” to Liked tracks.` : "");
        } catch (error) {
            setFeedback(error instanceof Error ? error.message : "Could not update Liked tracks.");
        } finally {
            setBusy(false);
        }
    }

    function renderItem(item: MusicItem, index: number, playbackActions: boolean) {
        const uri = item.uri;
        return (
            <li key={`${uri ?? item.title}-${index}`} className="music-item music-item--catalogue">
                <div className="music-thumbnail">
                    <AlbumArtwork url={item.artwork_url} demo={false} />
                </div>
                <div className="music-item-meta">
                    <strong>{item.title}</strong>
                    <small>{item.subtitle || item.kind}</small>
                </div>
                <div className="music-item-actions">
                    {item.url && <a href={item.url} target="_blank" rel="noreferrer">Open</a>}
                    {playbackActions && item.playable && uri && (
                        <>
                            <button
                                type="button"
                                disabled={busy || !canControl || restricted}
                                onClick={() => void run(() => playSelection(uri), "Play requested.")}
                            >
                                Play
                            </button>
                            {item.kind === "track" && !dj && (
                                <button
                                    type="button"
                                    disabled={busy || !canControl || restricted}
                                    onClick={() => void run(async () => {
                                        if (!await onAdd(uri)) {
                                            throw new Error("Could not add this track to the queue.");
                                        }
                                    }, "Added to queue.")}
                                >
                                    Queue
                                </button>
                            )}
                        </>
                    )}
                    {playbackActions && !item.playable && <small>Unavailable</small>}
                    {source === "liked" && canUseLibrary && item.kind === "track" && uri && (
                        <button
                            type="button"
                            aria-label={`Remove ${item.title} from Liked tracks`}
                            disabled={busy}
                            onClick={() => void changeLikedTrack({ uri, title: item.title }, false)}
                        >
                            Remove
                        </button>
                    )}
                </div>
            </li>
        );
    }

    return (
        <section className="music-drawer" aria-label="Music drawer">
            <button
                type="button"
                className="connection-action"
                aria-expanded={open}
                aria-controls="music-drawer-content"
                onClick={toggle}
            >
                {open ? "Hide music drawer" : "Music, queue & devices"}
            </button>
            {open && (
                <div className="music-drawer-body" id="music-drawer-content">
                    {demo ? (
                        <>
                            <p>Demo tracks use fictional metadata and play no audio.</p>
                            <ul>{demoChoices.map((track) => (
                                <li key={track.title} className="music-item">
                                    <span>{track.title} · {track.artist}</span>
                                    <button type="button" onClick={() => onDemoTrack(track)}>Select</button>
                                </li>
                            ))}</ul>
                        </>
                    ) : (
                        <>
                            <header className="music-drawer-heading">
                                <h2>Choose music</h2>
                                <a className="spotify-brand" href="https://open.spotify.com/" target="_blank" rel="noreferrer">
                                    <img src="/spotify-white.png" alt="Open Spotify" />
                                </a>
                            </header>
                            <div className="music-tabs" role="group" aria-label="Browse Spotify">
                                {sources.filter(({ id }) => id !== "queue" || !dj).map(({ id, label }) => (
                                    <button
                                        type="button"
                                        key={id}
                                        aria-pressed={source === id}
                                        onClick={() => chooseSource(id)}
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>
                            <label className="music-dj">
                                <input
                                    type="checkbox"
                                    checked={dj}
                                    disabled={playback?.dj === true}
                                    onChange={(event) => onDjChange(event.target.checked)}
                                />
                                Spotify DJ session
                            </label>
                            {!canUseLibrary && <a href={spotifyLoginUrl}>Update Spotify permissions</a>}
                            {(!canControl || restricted) && (
                                <p>Playback commands need permission and an unrestricted Spotify device.</p>
                            )}
                            {source === "search" && (
                                <div className="music-search">
                                    <label>
                                        Search Spotify
                                        <input
                                            type="search"
                                            maxLength={200}
                                            value={query}
                                            onChange={(event) => {
                                                music.reset();
                                                setQuery(event.target.value);
                                            }}
                                        />
                                    </label>
                                    <label>
                                        Result type
                                        <select value={kind} onChange={(event) => {
                                            music.reset();
                                            setKind(event.target.value as SearchKind);
                                        }}>
                                            <option value="track">Tracks</option>
                                            <option value="album">Albums</option>
                                            <option value="artist">Artists</option>
                                        </select>
                                    </label>
                                </div>
                            )}
                            {source === "liked" && removedTrack && libraryChanges.get(removedTrack.uri) === false && (
                                <div className="music-drawer-feedback">
                                    <span role="status">Removed “{removedTrack.title}” from Liked tracks.</span>
                                    <button type="button" disabled={busy} onClick={() => void changeLikedTrack(removedTrack, true)}>
                                        Undo
                                    </button>
                                </div>
                            )}
                            {browse && (
                                <>
                                    {music.error && <p role="alert">{music.error}</p>}
                                    {music.loading && <p role="status">Loading music…</p>}
                                    {!!visibleItems?.length && <ul>{visibleItems.map((item, i) => renderItem(item, i, true))}</ul>}
                                    {visibleItems?.length === 0 && (
                                        <p>{source === "liked" ? "No liked tracks to show." : "No music found."}</p>
                                    )}
                                    {(music.page?.next_cursor || music.page?.next_offset != null) && (
                                        <button type="button" disabled={music.loading} onClick={music.more}>
                                            Load more
                                        </button>
                                    )}
                                </>
                            )}
                            {source === "queue" && (
                                <>
                                    {queue.error ? <p role="alert">{queue.error}</p> : (
                                        <>
                                            {queue.items === null && <p role="status">Loading queue…</p>}
                                            {queue.items?.length === 0 && <p>No upcoming items.</p>}
                                            <ul>{queue.items?.slice(0, 20).map((item, i) => renderItem(item, i, false))}</ul>
                                        </>
                                    )}
                                </>
                            )}
                            {source === "devices" && (
                                <>
                                    {devices.error && <p role="alert">{devices.error}</p>}
                                    {!devices.error && devices.items === null && <p role="status">Finding devices…</p>}
                                    {devices.items?.length === 0 && <p>Open Spotify on a device to make it available.</p>}
                                    <ul>{devices.items?.map((device, index) => {
                                        const active = playback?.device?.id
                                            ? playback.device.id === device.id
                                            : device.is_active;
                                        const id = device.id;
                                        return (
                                            <li key={id ?? index} className="music-item">
                                                <span>{device.name} {active && "· Active"}</span>
                                                {device.is_restricted || !id ? <small>Unavailable for transfer</small> : (
                                                    <button
                                                        type="button"
                                                        disabled={busy || active || !canControl}
                                                        onClick={() => void run(
                                                            () => transferToDevice(id), "Transfer requested.",
                                                        )}
                                                    >
                                                        Use device
                                                    </button>
                                                )}
                                            </li>
                                        );
                                    })}</ul>
                                </>
                            )}
                            {!browse && (
                                <button type="button" onClick={() => setRevision((current) => current + 1)}>
                                    Refresh {source}
                                </button>
                            )}
                            <p role="status">{feedback}</p>
                        </>
                    )}
                </div>
            )}
        </section>
    );
}
