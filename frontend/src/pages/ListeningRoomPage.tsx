import { useEffect, useState } from "react";

import type { ListeningMode, Track } from "../api/listeningRoom";
import { spotifyLoginUrl } from "../api/spotify";
import { NowPlayingCard } from "../components/NowPlayingCard";
import { MusicDrawer } from "../components/MusicDrawer";
import { PlaybackControls } from "../components/PlaybackControls";
import { PlaybackDeck } from "../components/PlaybackDeck";
import { PlaybackOptions } from "../components/PlaybackOptions";
import { SavedTrackButton } from "../components/SavedTrackButton";
import { useListeningShortcuts } from "../hooks/useListeningShortcuts";
import { useRewind } from "../hooks/useRewind";
import { useNowPlaying } from "../hooks/useNowPlaying";
import { usePlaybackControls } from "../hooks/usePlaybackControls";
import { useSpotifyConnection } from "../hooks/useSpotifyConnection";
import { useUpcomingTrack } from "../hooks/useUpcomingTrack";
import { ListeningModeSelector } from "../navigation/ListeningModeSelector";
import {
    listeningViews,
    ListeningViewSelector,
    type ListeningView,
} from "../navigation/ListeningViewSelector";
import { readPreference, savePreference } from "../utils/preferences";

import "./listeningRoom.css";

const sourcePreference = "resonance.listening-source";
const viewPreference = "resonance.listening-view";

export function ListeningRoomPage() {
    const [selectedMode, setSelectedMode] = useState<ListeningMode>(() => {
        const params = new URLSearchParams(window.location.search);

        if (params.get("spotify") === "connected") {
            return "spotify";
        }

        return readPreference(sourcePreference) === "spotify" ? "spotify" : "demo";
    });
    const [view, setView] = useState<ListeningView>(() => {
        const saved = readPreference(viewPreference);
        return listeningViews.find((candidate) => candidate.id === saved)?.id ?? "cinema";
    });
    const [demoPosition, setDemoPosition] = useState<number | null>(null);
    const [demoVolume, setDemoVolume] = useState<number | null>(null);
    const [demoTrack, setDemoTrack] = useState<Track | null>(null);
    const [manualDj, setManualDj] = useState(false);
    const [libraryChanges, setLibraryChanges] = useState<ReadonlyMap<string, boolean>>(() => new Map());

    function updateLibrary(uri: string, saved: boolean) {
        setLibraryChanges((previous) => new Map(previous).set(uri, saved));
    }
    const spotify = useSpotifyConnection();
    const connected = spotify.connection?.connected === true;
    useEffect(() => {
        if (!connected) setLibraryChanges((previous) => previous.size ? new Map() : previous);
    }, [connected]);
    const mode = connected ? selectedMode : "demo";
    const nowPlaying = useNowPlaying(mode);
    const dj = mode === "spotify" && (manualDj || nowPlaying.playback?.dj === true);
    const upcoming = useUpcomingTrack(nowPlaying.playback, !dj);
    const controls = usePlaybackControls(
        nowPlaying.playback,
        nowPlaying.observedAt,
        nowPlaying.positionAt,
        (action) => nowPlaying.refresh(true, action.type === "play"),
    );
    const canControl = spotify.connection?.can_control === true;
    const controlsDisabled =
        controls.busy ||
        nowPlaying.loading ||
        spotify.disconnecting ||
        nowPlaying.playback?.status === "disconnected" ||
        nowPlaying.playback?.device?.is_restricted === true;
    let playback = mode === "demo" && nowPlaying.playback
        ? {
            ...nowPlaying.playback,
            track: demoTrack ?? nowPlaying.playback.track,
            progress_ms: demoPosition ?? nowPlaying.playback.progress_ms,
            volume_percent: demoVolume ?? nowPlaying.playback.volume_percent,
        }
        : controls.playback;
    const track = playback?.track;
    if (playback && track?.spotify_url && track.spotify_url === upcoming?.spotify_url) {
        playback = {
            ...playback,
            track: { ...track, artwork_url: track.artwork_url ?? upcoming.artwork_url },
        };
    }
    const liveControls = mode === "spotify" && canControl && !controlsDisabled;
    const canSeekBack = liveControls && Boolean(playback?.track) &&
        !playback?.disallowed?.includes("seeking");
    const canSkipBack = liveControls && !playback?.disallowed?.includes("skipping_prev");
    const rewind = useRewind(track?.spotify_url ?? track?.title, canSeekBack, canSkipBack, controls.run);
    useListeningShortcuts(playback, liveControls, controls.run, rewind);

    useEffect(() => {
        if (connected) {
            savePreference(sourcePreference, selectedMode);
        }
    }, [connected, selectedMode]);

    function changeView(nextView: ListeningView) {
        setView(nextView);
        savePreference(viewPreference, nextView);
    }

    async function handleDisconnect() {
        if (await spotify.disconnect()) {
            setSelectedMode("demo");
            savePreference(sourcePreference, "demo");
        }
    }

    const playbackDeck = (
        <PlaybackDeck
            key={mode}
            playback={playback}
            observedAt={controls.observedAt}
            disabled={mode === "spotify" && (controlsDisabled || !canControl)}
            options={mode === "spotify" && playback && (
                <PlaybackOptions
                    playback={playback}
                    disabled={controlsDisabled || !canControl}
                    onCommand={controls.run}
                >
                    {spotify.connection?.can_use_library && track?.uri?.startsWith("spotify:track:") && (
                        <SavedTrackButton
                            key={track.uri}
                            uri={track.uri}
                            knownSaved={libraryChanges.get(track.uri)}
                            onSavedChange={updateLibrary}
                        />
                    )}
                </PlaybackOptions>
            )}
            onSeek={mode === "demo"
                ? setDemoPosition
                : (positionMs) => void controls.run({ type: "seek", positionMs })}
            onVolume={mode === "demo"
                ? setDemoVolume
                : (percent) => void controls.run({ type: "volume", percent })}
        >
            {mode === "spotify" && canControl && (
                <PlaybackControls
                    playing={playback?.status === "playing" || playback?.status === "interlude"}
                    disabled={controlsDisabled}
                    disallowed={playback?.disallowed ?? []}
                    canRewind={canSeekBack || canSkipBack}
                    onRewind={rewind}
                    onCommand={controls.run}
                />
            )}
        </PlaybackDeck>
    );

    return (
        <div className="room-content listening-room" data-view={view}>
            <header className="room-heading">
                <h1>Listening Room</h1>
                {connected ? (
                    <button
                        className="connection-action"
                        type="button"
                        disabled={spotify.disconnecting}
                        onClick={handleDisconnect}
                    >
                        {spotify.disconnecting ? "Disconnecting…" : "Disconnect Spotify"}
                    </button>
                ) : spotify.connection?.configured && (
                    <a className="connection-action" href={spotifyLoginUrl}>
                        Connect Spotify
                    </a>
                )}
            </header>

            <div className="listening-toolbar">
                <ListeningViewSelector view={view} onChange={changeView} />
                <ListeningModeSelector
                    mode={mode}
                    spotifyAvailable={connected}
                    onChange={setSelectedMode}
                />
            </div>

            <MusicDrawer
                playback={playback}
                connected={connected}
                demo={mode === "demo"}
                canControl={canControl}
                canUseLibrary={spotify.connection?.can_use_library === true}
                libraryChanges={libraryChanges}
                onSavedChange={updateLibrary}
                dj={dj}
                onDjChange={setManualDj}
                onUpdate={() => nowPlaying.refresh(true)}
                onAdd={(uri) => controls.run({ type: "queue", uri })}
                onDemoTrack={(choice) => {
                    setDemoTrack(choice);
                    setDemoPosition(0);
                }}
            />

            <NowPlayingCard
                mode={mode}
                playback={playback}
                lastTrack={nowPlaying.lastTrack}
                error={nowPlaying.error}
                loading={nowPlaying.loading}
                onRefresh={nowPlaying.refresh}
                controls={playbackDeck}
            >
                {mode === "spotify" && (
                    <>
                        {(!canControl || !spotify.connection?.can_read_playback) && (
                            <p className="room-notice">
                                <a href={spotifyLoginUrl}>
                                    {canControl
                                        ? "Enable Spotify device volume"
                                        : "Enable Spotify playback controls"}
                                </a>
                            </p>
                        )}
                        {controls.error && (
                            <p className="room-notice" role="alert">{controls.error}</p>
                        )}
                        {playback?.device?.is_restricted && (
                            <p className="room-notice">This Spotify device does not accept remote controls.</p>
                        )}
                    </>
                )}
            </NowPlayingCard>

            <div className="room-notice" role="status">
                {spotify.notice ?? (
                    spotify.connection?.configured === false
                        ? "Demo mode is available without Spotify credentials."
                        : null
                )}
            </div>
        </div>
    );
}
