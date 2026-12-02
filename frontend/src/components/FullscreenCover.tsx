import { useEffect, useRef, useState } from "react";

import { AlbumArtwork } from "./AlbumArtwork";
import { PlayerIcon } from "./PlayerIcon";

import "./fullscreenCover.css";

interface FullscreenCoverProps {
    title: string;
    album: string;
    url: string | null;
    demo: boolean;
}

export function FullscreenCover({ title, album, url, demo }: FullscreenCoverProps) {
    const trigger = useRef<HTMLButtonElement>(null);
    const dialog = useRef<HTMLDialogElement>(null);
    const stage = useRef<HTMLDivElement>(null);
    const enteredFullscreen = useRef(false);
    const hideTitleTimer = useRef<number | undefined>(undefined);
    const [open, setOpen] = useState(false);
    const [showTitle, setShowTitle] = useState(false);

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
            window.clearTimeout(hideTitleTimer.current);
        };
    }, []);

    function revealTitle() {
        window.clearTimeout(hideTitleTimer.current);
        setShowTitle(true);
        hideTitleTimer.current = window.setTimeout(() => setShowTitle(false), 2400);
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
                    window.clearTimeout(hideTitleTimer.current);
                    setShowTitle(false);
                    setOpen(false);
                    trigger.current?.focus({ preventScroll: true });
                }}
            >
                <div
                    className="cover-stage"
                    ref={stage}
                    onPointerMove={revealTitle}
                    onPointerDown={revealTitle}
                    data-show-title={showTitle ? "true" : undefined}
                >
                    {open && <AlbumArtwork url={url} demo={demo} />}
                    {open && <p className="cover-track-title">{title}</p>}
                    <button
                        className="cover-close"
                        type="button"
                        aria-label="Close fullscreen cover"
                        onClick={hideCover}
                    >
                        <span aria-hidden="true">×</span>
                    </button>
                </div>
            </dialog>
        </>
    );
}
