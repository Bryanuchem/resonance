import { useEffect, useRef, useState } from "react";

import { AlbumArtwork } from "./AlbumArtwork";

interface FullscreenCoverProps {
    title: string;
    url: string | null;
    demo: boolean;
}

export function FullscreenCover({ title, url, demo }: FullscreenCoverProps) {
    const trigger = useRef<HTMLButtonElement>(null);
    const dialog = useRef<HTMLDialogElement>(null);
    const stage = useRef<HTMLDivElement>(null);
    const enteredFullscreen = useRef(false);
    const [open, setOpen] = useState(false);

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
        return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
    }, []);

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
            <button className="text-button" type="button" ref={trigger} onClick={showCover}>
                Fullscreen cover
            </button>
            <dialog
                className="cover-dialog"
                ref={dialog}
                aria-label={`Album cover for ${title}`}
                onClose={() => {
                    setOpen(false);
                    trigger.current?.focus({ preventScroll: true });
                }}
            >
                <div className="cover-stage" ref={stage}>
                    {open && <AlbumArtwork url={url} demo={demo} />}
                    <button
                        className="cover-close"
                        type="button"
                        aria-label="Close fullscreen cover"
                        onClick={hideCover}
                    >
                        ×
                    </button>
                </div>
            </dialog>
        </>
    );
}
