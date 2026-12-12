import { useEffect, useRef, useState, type ReactNode } from "react";

import { formatTrackCredit } from "../utils/trackCredit";
import { AlbumArtwork } from "./AlbumArtwork";
import { PlayerIcon } from "./PlayerIcon";

import "./fullscreenCover.css";

interface FullscreenCoverProps {
    title: string;
    artist: string;
    artists?: string[];
    album: string;
    url: string | null;
    spotifyUrl: string | null;
    demo: boolean;
    controls: ReactNode;
}

export function FullscreenCover({
    title,
    artist,
    artists,
    album,
    url,
    spotifyUrl,
    demo,
    controls,
}: FullscreenCoverProps) {
    const { credit, song } = formatTrackCredit(title, artist, artists);
    const caption = credit ? `${credit} - ${song}` : song;
    const trigger = useRef<HTMLButtonElement>(null);
    const dialog = useRef<HTMLDialogElement>(null);
    const stage = useRef<HTMLDivElement>(null);
    const enteredFullscreen = useRef(false);
    const hideControlsTimer = useRef<number | undefined>(undefined);
    const [open, setOpen] = useState(false);
    const [showControls, setShowControls] = useState(false);

    useEffect(() => {
        function handleFullscreenChange() {
            if (document.fullscreenElement === stage.current) {
                enteredFullscreen.current = true;
            } else if (enteredFullscreen.current) {
                enteredFullscreen.current = false;
                dialog.current?.close();
            }
        }

        document.addEventListener("fullscreenchange", handleFullscreenChange);
        return () => {
            document.removeEventListener("fullscreenchange", handleFullscreenChange);
            window.clearTimeout(hideControlsTimer.current);
        };
    }, []);

    function revealControls() {
        window.clearTimeout(hideControlsTimer.current);
        setShowControls(true);
        hideControlsTimer.current = window.setTimeout(() => setShowControls(false), 2400);
    }

    function showCover() {
        const coverDialog = dialog.current;
        const coverStage = stage.current;
        if (!coverDialog || !coverStage || coverDialog.open) {
            return;
        }

        setOpen(true);
        coverDialog.showModal();
        if (typeof coverStage.requestFullscreen === "function") {
            void coverStage.requestFullscreen().catch(() => {
                // The dialog fills the browser viewport when native fullscreen is unavailable.
            });
        }
    }

    function hideCover() {
        if (document.fullscreenElement === stage.current) {
            void document.exitFullscreen().catch(() => {});
        }

        dialog.current?.close();
    }

    return (
        <>
            <button
                className="cover-trigger"
                type="button"
                ref={trigger}
                title="Fullscreen cover"
                aria-label="Fullscreen cover"
                onClick={showCover}
            >
                <PlayerIcon name="fullscreen" />
            </button>
            <dialog
                className="cover-dialog"
                ref={dialog}
                aria-label={`Album cover for ${album}`}
                onClose={() => {
                    window.clearTimeout(hideControlsTimer.current);
                    setShowControls(false);
                    setOpen(false);
                    trigger.current?.focus({ preventScroll: true });
                }}
            >
                <div
                    className="cover-stage"
                    ref={stage}
                    onPointerMove={revealControls}
                    onPointerDown={revealControls}
                    onKeyDown={revealControls}
                    data-show-controls={showControls ? "true" : undefined}
                >
                    {open && <AlbumArtwork url={url} demo={demo} />}
                    {open && spotifyUrl && (
                        <a
                            className="spotify-brand cover-brand"
                            href={spotifyUrl}
                            target="_blank"
                            rel="noreferrer"
                        >
                            <img src="/spotify-white.png" alt="Open in Spotify" />
                        </a>
                    )}
                    {open && (
                        <div className="cover-footer">
                            <div className="cover-controls">{controls}</div>
                            <p className="cover-track-title" title={caption}>
                                {credit ? <>{credit} <span>- {song}</span></> : song}
                            </p>
                        </div>
                    )}
                    <div className="cover-top">
                        <button
                            className="cover-close"
                            type="button"
                            aria-label="Close fullscreen cover"
                            onClick={hideCover}
                        >
                            <span aria-hidden="true">×</span>
                        </button>
                    </div>
                </div>
            </dialog>
        </>
    );
}
