import type { ReactNode } from "react";

import type { ListeningMode, NowPlaying } from "../api/listeningRoom";

import { AlbumArtwork } from "./AlbumArtwork";
import { FullscreenCover } from "./FullscreenCover";
import { PlaybackStateCard } from "./PlaybackStateCard";

interface NowPlayingCardProps {
    mode: ListeningMode;
    playback: NowPlaying | null;
    error: string | null;
    loading: boolean;
    onRefresh: () => void;
    children: ReactNode;
}

export function NowPlayingCard({
    mode,
    playback,
    error,
    loading,
    onRefresh,
    children,
}: NowPlayingCardProps) {
    const track = playback?.track;
    if (!track) {
        return (
            <PlaybackStateCard
                playback={playback}
                error={error}
                loading={loading}
                onRefresh={onRefresh}
            >
                {children}
            </PlaybackStateCard>
        );
    }

    const status = playback.status === "playing" ? "Playing" : "Paused";

    return (
        <section className="now-playing" aria-label="Now playing">
            <div className="artwork-frame">
                <AlbumArtwork url={track.artwork_url} demo={mode === "demo"} />
                <div className="record" aria-hidden="true">
                    <span />
                </div>
            </div>
            <div className="track-details">
                <div className="track-summary" aria-live="polite" aria-atomic="true">
                    <p className="playback-label">
                        {mode === "demo" ? "Demo preview" : "Spotify now playing"}
                    </p>
                    <h2>{track.title}</h2>
                    <p className="track-artist">{track.artist}</p>
                    <p className="track-meta">{track.album} · {status}</p>
                    {mode === "demo" && (
                        <p className="track-meta">
                            Fictional track data. No audio plays in demo mode.
                        </p>
                    )}
                </div>
                {children}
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
            </div>
        </section>
    );
}
