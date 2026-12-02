import type { ReactNode } from "react";

import type { NowPlaying } from "../api/listeningRoom";
import { spotifyLoginUrl } from "../api/spotify";

interface PlaybackStateCardProps {
    playback: NowPlaying | null;
    error: string | null;
    loading: boolean;
    onRefresh: () => void;
    children: ReactNode;
}

export function PlaybackStateCard({
    playback,
    error,
    loading,
    onRefresh,
    children,
}: PlaybackStateCardProps) {
    if (loading) {
        return (
            <section className="now-playing now-playing--loading" aria-label="Now playing">
                <span className="player-sr-only" role="status">Loading playback</span>
                <div className="artwork-frame" aria-hidden="true">
                    <div className="artwork playback-skeleton" />
                </div>
                <div className="skeleton-details" aria-hidden="true">
                    <span className="playback-skeleton skeleton-label" />
                    <span className="playback-skeleton skeleton-title" />
                    <span className="playback-skeleton skeleton-byline" />
                    <span className="playback-skeleton skeleton-timeline" />
                </div>
            </section>
        );
    }

    const disconnected = playback?.status === "disconnected";
    const failed = Boolean(error || playback?.status === "unavailable");
    const waitingToRetry = Boolean(playback?.retry_after_seconds);
    const interlude = playback?.status === "interlude";
    const title = disconnected
        ? "Spotify disconnected"
        : failed ? "Playback unavailable" : interlude ? "Spotify interlude" : "Nothing playing";
    const message = error ?? playback?.message ?? (
        disconnected
            ? "Reconnect your Spotify account to see what’s playing."
            : failed
                ? "We couldn’t load your playback. Try again in a moment."
                : "Start a track in Spotify and it will appear here."
    );

    return (
        <section className="now-playing now-playing--state" aria-label="Now playing">
            <div className="track-details">
                <div role={failed ? "alert" : "status"}>
                    <h2>{title}</h2>
                    <p className="track-meta">{message}</p>
                </div>
                {disconnected ? (
                    <a className="connection-action" href={spotifyLoginUrl}>Reconnect Spotify</a>
                ) : failed ? (
                    <button
                        className="connection-action"
                        type="button"
                        onClick={onRefresh}
                        disabled={waitingToRetry}
                    >
                        {waitingToRetry ? "Waiting to retry…" : "Try again"}
                    </button>
                ) : (
                    <>
                        {!interlude && <a
                            className="connection-action"
                            href="https://open.spotify.com/"
                            target="_blank"
                            rel="noreferrer"
                        >
                            Open Spotify
                        </a>}
                        {children}
                    </>
                )}
            </div>
        </section>
    );
}
