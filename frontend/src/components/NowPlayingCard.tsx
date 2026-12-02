import type { ReactNode } from "react";

import type { ListeningMode, NowPlaying, Track } from "../api/listeningRoom";
import { formatTrackCredit } from "../utils/trackCredit";

import { AlbumArtwork } from "./AlbumArtwork";
import { FullscreenCover } from "./FullscreenCover";
import { PlaybackStateCard } from "./PlaybackStateCard";

interface NowPlayingCardProps {
    mode: ListeningMode;
    playback: NowPlaying | null;
    lastTrack: Track | null;
    error: string | null;
    loading: boolean;
    onRefresh: () => void;
    controls: ReactNode;
    children: ReactNode;
}

export function NowPlayingCard({
    mode,
    playback,
    lastTrack,
    error,
    loading,
    onRefresh,
    controls,
    children,
}: NowPlayingCardProps) {
    const interlude = playback?.status === "interlude";
    const track = interlude ? lastTrack : playback?.track;
    if (!track) {
        return (
            <PlaybackStateCard
                playback={playback}
                error={error}
                loading={loading}
                onRefresh={onRefresh}
            >
                {controls}
                {children}
            </PlaybackStateCard>
        );
    }

    const status = playback?.status === "playing" ? "Playing" : "Paused";
    const { credit, song } = formatTrackCredit(track.title, track.artist, track.artists);

    return (
        <section className="now-playing" aria-label="Now playing">
            <div className="artwork-frame">
                <AlbumArtwork url={track.artwork_url} demo={mode === "demo"} />
                <div className="record" aria-hidden="true">
                    <span />
                </div>
            </div>
            {(track.artwork_url || mode === "demo") && (
                <FullscreenCover
                    title={interlude ? "Spotify interlude" : track.title}
                    artist={interlude ? "" : track.artist}
                    artists={interlude ? undefined : track.artists}
                    album={track.album}
                    url={track.artwork_url}
                    demo={mode === "demo"}
                    controls={controls}
                />
            )}
            <div className="track-details">
                <div className="track-summary" aria-live="polite" aria-atomic="true">
                    <p className="playback-label">
                        {mode === "demo" ? "Demo preview" : "Spotify now playing"}
                    </p>
                    <h2>{interlude ? "Spotify interlude" : song}</h2>
                    {interlude ? (
                        <p className="track-meta">Last track: {track.title} · {track.artist}</p>
                    ) : (
                        <>
                            <p className="track-artist">{credit}</p>
                            <p className="track-meta">{track.album} · {status}</p>
                        </>
                    )}
                    {mode === "demo" && (
                        <p className="track-meta">
                            Fictional track data. No audio plays in demo mode.
                        </p>
                    )}
                </div>
                {controls}
                {children}
                {track.spotify_url && !interlude && (
                    <div className="track-links">
                        <a
                            className="track-link"
                            href={track.spotify_url}
                            target="_blank"
                            rel="noreferrer"
                        >
                            Open in Spotify <span aria-hidden="true">↗</span>
                        </a>
                    </div>
                )}
            </div>
        </section>
    );
}
