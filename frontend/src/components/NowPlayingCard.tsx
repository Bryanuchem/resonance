import type { ReactNode } from "react";

import type { ListeningMode, NowPlaying, Track } from "../api/listeningRoom";
import { formatTrackCredit } from "../utils/trackCredit";

import { AlbumArtwork } from "./AlbumArtwork";
import { FullscreenCover } from "./FullscreenCover";
import { PlaybackStateCard } from "./PlaybackStateCard";

function TrackLink({ href, children }: { href?: string | null; children: ReactNode }) {
    return href ? (
        <a className="track-metadata-link" href={href} target="_blank" rel="noreferrer">
            {children}
        </a>
    ) : children;
}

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

    const { credit, song } = formatTrackCredit(track.title, track.artist, track.artists);

    return (
        <section
            className="now-playing"
            aria-label="Now playing"
            data-demo-album={mode === "demo" ? track.album : undefined}
            data-playing={playback?.status === "playing" ? "true" : undefined}
        >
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
                    spotifyUrl={interlude ? null : track.spotify_url}
                    demo={mode === "demo"}
                    controls={controls}
                />
            )}
            <div className="track-details">
                <div className="track-summary" aria-live="polite" aria-atomic="true">
                    <p className={mode === "demo" ? "playback-label" : "playback-label spotify-brand"}>
                        {mode === "demo" ? "Demo preview" : <img src="/spotify-white.png" alt="Spotify" />}
                    </p>
                    <h2>
                        {interlude ? "Spotify interlude" : <TrackLink href={track.spotify_url}>{song}</TrackLink>}
                    </h2>
                    {interlude ? (
                        <p className="track-meta">Last track: {track.title} · {track.artist}</p>
                    ) : (
                        <>
                            <p className="track-artist"><TrackLink href={track.artist_url}>{credit}</TrackLink></p>
                            <p className="track-meta"><TrackLink href={track.album_url}>{track.album}</TrackLink></p>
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
            </div>
        </section>
    );
}
