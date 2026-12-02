import { useEffect, useState } from "react";

export function useSpotifyList<T>(
    enabled: boolean,
    load: (signal: AbortSignal) => Promise<T[]>,
    revision: number | string,
) {
    const [items, setItems] = useState<T[] | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        setItems(null);
        setError(null);
        if (!enabled) {
            return;
        }

        const controller = new AbortController();
        void load(controller.signal).then((result) => {
            if (!controller.signal.aborted) {
                setItems(result);
            }
        }).catch((error: unknown) => {
            if (!controller.signal.aborted) {
                setError(error instanceof Error ? error.message : "Spotify is unavailable.");
            }
        });

        return () => controller.abort();
    }, [enabled, load, revision]);

    return { items, error };
}
