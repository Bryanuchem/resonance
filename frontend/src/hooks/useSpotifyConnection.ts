import { useEffect, useState } from "react";

import {
    disconnectSpotify,
    fetchSpotifyConnection,
    type SpotifyConnection,
} from "../api/spotify";

function getCallbackMessage(): string | null {
    const result = new URLSearchParams(window.location.search).get("spotify");

    if (result === "error") {
        return "Spotify sign-in did not complete. You can try connecting again.";
    }

    return null;
}

export function useSpotifyConnection() {
    const [connection, setConnection] = useState<SpotifyConnection | null>(null);
    const [notice, setNotice] = useState(getCallbackMessage);
    const [disconnecting, setDisconnecting] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        const url = new URL(window.location.href);

        if (url.searchParams.has("spotify")) {
            url.searchParams.delete("spotify");
            window.history.replaceState(null, "", url);
        }

        async function loadConnection() {
            try {
                const status = await fetchSpotifyConnection(controller.signal);

                if (!controller.signal.aborted) {
                    setConnection(status);
                }
            } catch {
                if (!controller.signal.aborted) {
                    setNotice("Could not check the Spotify connection.");
                }
            }
        }

        void loadConnection();

        return () => controller.abort();
    }, []);

    async function disconnect(): Promise<boolean> {
        setDisconnecting(true);
        setNotice(null);

        try {
            await disconnectSpotify();
            setConnection((current) => current && {
                ...current,
                connected: false,
                can_control: false,
                can_read_playback: false,
            });
            return true;
        } catch {
            setNotice("Could not disconnect Spotify. Try again.");
            return false;
        } finally {
            setDisconnecting(false);
        }
    }

    return { connection, notice, disconnecting, disconnect };
}
