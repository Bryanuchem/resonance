import { useEffect, useState } from "react";

import { musicRequest, setTrackSaved } from "../api/music";

export function SavedTrackButton({ uri, knownSaved, onSavedChange }: {
    uri: string;
    knownSaved?: boolean;
    onSavedChange: (uri: string, saved: boolean) => void;
}) {
    const [remoteSaved, setRemoteSaved] = useState<boolean | null>(null);
    const [pending, setPending] = useState<boolean | null>(null);
    const [notice, setNotice] = useState("");
    const path = `/music/saved?uri=${encodeURIComponent(uri)}`;
    const saved = knownSaved ?? remoteSaved;
    const label = saved ? "Remove from Liked tracks" : "Save to Liked tracks";

    useEffect(() => {
        if (knownSaved !== undefined) return;
        const controller = new AbortController();
        void musicRequest<{ saved: boolean }>(path, { signal: controller.signal })
            .then((result) => {
                if (!controller.signal.aborted) {
                    setRemoteSaved(result.saved);
                }
            })
            .catch(() => {
                if (!controller.signal.aborted) {
                    setNotice("Spotify did not provide the saved state for this track.");
                }
            });

        return () => controller.abort();
    }, [path, knownSaved]);

    async function toggle() {
        if (saved === null || pending !== null) {
            return;
        }

        const next = !saved;
        setPending(next);
        setNotice("");
        try {
            await setTrackSaved(uri, next);
            onSavedChange(uri, next);
            setNotice(next ? "Saved to Liked tracks." : "Removed from Liked tracks.");
        } catch (error) {
            setNotice(error instanceof Error ? error.message : "Could not update your library.");
        } finally {
            setPending(null);
        }
    }

    return (
        <div className="room-notice">
            {saved !== null && (
                <button
                    type="button"
                    className="connection-action saved-track-button"
                    aria-label={label}
                    aria-pressed={saved}
                    title={label}
                    disabled={pending !== null}
                    onClick={toggle}
                >
                    <svg viewBox="0 0 24 24" aria-hidden="true" fill={saved ? "currentColor" : "none"}>
                        <path
                            d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8l8.8 8.8 8.8-8.8a5.5 5.5 0 0 0 0-7.8Z"
                            stroke="currentColor"
                            strokeWidth="1.6"
                            strokeLinejoin="round"
                        />
                    </svg>
                </button>
            )}
            {(notice || pending !== null) && (
                <p role="status">{pending === null ? notice : pending ? "Saving track…" : "Removing track…"}</p>
            )}
        </div>
    );
}
