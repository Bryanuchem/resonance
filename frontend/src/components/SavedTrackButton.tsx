import { useEffect, useState } from "react";

import { musicRequest } from "../api/music";

export function SavedTrackButton({ uri }: { uri: string }) {
    const [saved, setSaved] = useState<boolean | null>(null);
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState("");
    const path = `/music/saved?uri=${encodeURIComponent(uri)}`;

    useEffect(() => {
        const controller = new AbortController();
        void musicRequest<{ saved: boolean }>(path, { signal: controller.signal })
            .then((result) => {
                if (!controller.signal.aborted) {
                    setSaved(result.saved);
                }
            })
            .catch(() => {
                if (!controller.signal.aborted) {
                    setNotice("Spotify did not provide the saved state for this track.");
                }
            });

        return () => controller.abort();
    }, [path]);

    async function toggle() {
        if (saved === null || busy) {
            return;
        }

        const previous = saved;
        setBusy(true);
        setSaved(!previous);
        setNotice("");
        try {
            await musicRequest<void>(`${path}&saved=${!previous}`, { method: "POST" });
        } catch (error) {
            setSaved(previous);
            setNotice(error instanceof Error ? error.message : "Could not update your library.");
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="room-notice">
            {saved !== null && (
                <button type="button" className="connection-action" disabled={busy} onClick={toggle}>
                    {saved ? "Remove from Liked tracks" : "Save to Liked tracks"}
                </button>
            )}
            {notice && <p role="status">{notice}</p>}
        </div>
    );
}
