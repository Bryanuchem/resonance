import type { ReactNode } from "react";

import type { ListeningMode, NowPlaying } from "../api/listeningRoom";

import { AlbumArtwork } from "./AlbumArtwork";
import { FullscreenCover } from "./FullscreenCover";

interface NowPlayingCardProps {
    mode: ListeningMode;
    playback: NowPlaying | null;
    error: string | null;
    loading: boolean;
    onRefresh: () => void;
    children: ReactNode;
}

const playbackLabels = {
    playing: "Playing",
    paused: "Paused",
    idle: "Nothing playing",
    disconnected: "Spotify disconnected",
    unavailable: "Playback unavailable",
};

export function NowPlayingCard({
    mode,
    playback,
    error,
    loading,
    onRefresh,
    children,
}: NowPlayingCardProps) {
    const track = playback?.track;
    const status = playback ? playbackLabels[playback.status] : "Playback unavailable";
    const title = track?.title ?? (loading ? "Loading now playing…" : status);

    return (
        <section className="now-playing" aria-label="Now playing">
            <div className="artwork-frame">
                <AlbumArtwork url={track?.artwork_url} demo={mode === "demo"} />
                <div className="record" aria-hidden="true">
                    <span />
                </div>
            </div>
            <div className="track-details">
                <div className="track-summary" aria-live="polite" aria-atomic="true">
                    <p className="playback-label">
                        {mode === "demo" ? "Demo preview" : "Spotify now playing"}
                    </p>
                    <h2>{title}</h2>
                    {track && (
                        <>
                            <p className="track-artist">{track.artist}</p>
                            <p className="track-meta">{track.album} · {status}</p>
                        </>
                    )}
                    {(error || playback?.message) && (
                        <p className="track-meta">{error ?? playback?.message}</p>
                    )}
                    {mode === "demo" && (
                        <p className="track-meta">
                            Fictional track data. No audio plays in demo mode.
                        </p>
                    )}
                </div>
                {children}
                {track && (
                    <div className="track-links">
                        {track.spotify_url && (
                            <a
                                className="track-link"
                                href={track.spotify_url}
                                target="_blank"
                                rel="noreferrer"
                            >
                                Open in Spotify <span aria-hidden="true">↗</span>
                            </a>
                        )}
                        {(track.artwork_url || mode === "demo") && (
                            <FullscreenCover
                                title={track.album}
                                url={track.artwork_url}
                                demo={mode === "demo"}
                            />
                        )}
                    </div>
                )}
                {error && (
                    <button className="text-button" type="button" onClick={onRefresh}>
                        Try again
                    </button>
                )}
            </div>
        </section>
    );
}
