import { useEffect, useState } from "react";

import type { ListeningMode } from "../api/listeningRoom";
import { spotifyLoginUrl } from "../api/spotify";
import { NowPlayingCard } from "../components/NowPlayingCard";
import { PlaybackControls } from "../components/PlaybackControls";
import { PlaybackDeck } from "../components/PlaybackDeck";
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
    const spotify = useSpotifyConnection();
    const connected = spotify.connection?.connected === true;
    const mode = connected ? selectedMode : "demo";
    const nowPlaying = useNowPlaying(mode);
    const upcoming = useUpcomingTrack(nowPlaying.playback);
    const controls = usePlaybackControls(
        nowPlaying.playback,
        nowPlaying.observedAt,
        () => nowPlaying.refresh(true),
    );
    const canControl = spotify.connection?.can_control === true;
    const controlsDisabled =
        controls.busy ||
        nowPlaying.loading ||
        spotify.disconnecting ||
        nowPlaying.playback?.status === "disconnected";
    let playback = mode === "demo" && nowPlaying.playback
        ? {
            ...nowPlaying.playback,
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
