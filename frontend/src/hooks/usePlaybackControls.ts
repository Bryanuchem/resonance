import { useRef, useState } from "react";

import { sendPlaybackCommand, type PlaybackAction } from "../api/listeningRoom";

export function usePlaybackControls(onUpdate: () => void) {
    const inFlight = useRef(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function run(action: PlaybackAction) {
        if (inFlight.current) {
            return;
        }

        inFlight.current = true;
        setBusy(true);
        setError(null);

        try {
            await sendPlaybackCommand(action);
        } catch (error) {
            setError(error instanceof Error ? error.message : "Could not contact Spotify.");
        } finally {
            inFlight.current = false;
            setBusy(false);
            onUpdate();
        }
    }

    return { busy, error, run };
}
