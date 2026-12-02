import { useState } from "react";

import type { ListeningMode } from "../api/listeningRoom";
import { spotifyControlsUrl, spotifyLoginUrl } from "../api/spotify";
import { NowPlayingCard } from "../components/NowPlayingCard";
import { PlaybackControls } from "../components/PlaybackControls";
import { useNowPlaying } from "../hooks/useNowPlaying";
import { usePlaybackControls } from "../hooks/usePlaybackControls";
import { useSpotifyConnection } from "../hooks/useSpotifyConnection";
import { ListeningModeSelector } from "../navigation/ListeningModeSelector";

import "./listeningRoom.css";

export function ListeningRoomPage() {
    const [selectedMode, setSelectedMode] = useState<ListeningMode>(() => {
        const params = new URLSearchParams(window.location.search);

        return params.get("spotify") === "connected" ? "spotify" : "demo";
    });
    const spotify = useSpotifyConnection();
    const connected = spotify.connection?.connected === true;
    const mode = connected ? selectedMode : "demo";
    const nowPlaying = useNowPlaying(mode);
    const controls = usePlaybackControls(nowPlaying.refresh);

    async function handleDisconnect() {
        if (await spotify.disconnect()) {
            setSelectedMode("demo");
        }
    }

    return (
        <main className="listening-room">
            <header className="room-header">
                <p className="wordmark">Resonance</p>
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

            <div className="room-title">
                <h1>Listening Room</h1>
                <ListeningModeSelector
                    mode={mode}
                    spotifyAvailable={connected}
                    onChange={setSelectedMode}
                />
            </div>

            <NowPlayingCard
                mode={mode}
                playback={nowPlaying.playback}
                error={nowPlaying.error}
                loading={nowPlaying.loading}
                onRefresh={nowPlaying.refresh}
            />

            {mode === "spotify" && (
                <>
                    {spotify.connection?.can_control ? (
                        <PlaybackControls
                            playing={nowPlaying.playback?.status === "playing"}
                            disabled={
                                controls.busy ||
                                nowPlaying.loading ||
                                spotify.disconnecting ||
                                nowPlaying.playback?.status === "disconnected"
                            }
                            onCommand={controls.run}
                        />
                    ) : (
                        <p className="room-notice">
                            <a href={spotifyControlsUrl}>Enable Spotify playback controls</a>
                        </p>
                    )}
                    {controls.error && (
                        <p className="room-notice" role="alert">{controls.error}</p>
                    )}
                </>
            )}

            <div className="room-notice" role="status">
                {spotify.notice ?? (
                    spotify.connection?.configured === false
                        ? "Demo mode is available without Spotify credentials."
                        : null
                )}
            </div>
        </main>
    );
}
