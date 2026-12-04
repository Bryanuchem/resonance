import { useEffect, useState } from "react";

import { musicRequest, setTrackSaved } from "../api/music";

export function SavedTrackButton({ uri, knownSaved, onSavedChange }: {
    uri: string;
    knownSaved?: boolean;
    onSavedChange: (uri: string, saved: boolean) => void;
}) {
    const [remoteSaved, setRemoteSaved] = useState<boolean | null>(null);
    const [pending, setPending] = useState<boolean | null>(null);
    const [notice, setNotice] = useState<{ message: string; error?: boolean } | null>(null);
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
                    setNotice({ message: "Spotify did not provide the saved state for this track.", error: true });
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
        setNotice(null);
        try {
            await setTrackSaved(uri, next);
            onSavedChange(uri, next);
            setNotice({ message: next ? "Saved to Liked tracks." : "Removed from Liked tracks." });
        } catch (error) {
            setNotice({
                message: error instanceof Error ? error.message : "Could not update your library.",
                error: true,
            });
        } finally {
            setPending(null);
        }
    }

    return (
        <div className="saved-track-control">
            {saved !== null && (
                <button
                    type="button"
                    aria-label={label}
                    aria-pressed={saved}
                    title={label}
                    disabled={pending !== null}
                    onClick={toggle}
                >
                    <svg viewBox="0 0 24 24" aria-hidden="true" className="saved-track-icon">
                        <path
                            d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8l8.8 8.8 8.8-8.8a5.5 5.5 0 0 0 0-7.8Z"
                            stroke="currentColor"
                            strokeWidth="1.6"
                            strokeLinejoin="round"
                        />
                    </svg>
                </button>
            )}
            <span role="status" className={notice?.error ? "saved-track-error" : "player-sr-only"}>
                {pending === null ? notice?.message : pending ? "Saving track…" : "Removing track…"}
            </span>
        </div>
    );
}
