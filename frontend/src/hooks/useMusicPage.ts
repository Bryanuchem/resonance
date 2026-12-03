import { useCallback, useEffect, useState } from "react";

import { fetchMusic, type MusicPage, type MusicSource, type SearchKind } from "../api/music";

export function useMusicPage(open: boolean, source: MusicSource, kind: SearchKind, query: string) {
    const [position, setPosition] = useState({ offset: 0, cursor: null as string | null });
    const [page, setPage] = useState<MusicPage | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!open || (source === "search" && !query.trim())) {
            setLoading(false);
            return;
        }

        const request = new AbortController();
        setLoading(true);
        setError(null);
        const timer = window.setTimeout(async () => {
            try {
                const result = await fetchMusic(
                    source, kind, query.trim(), position.offset, position.cursor, request.signal,
                );
                if (!request.signal.aborted) {
                    setPage((previous) => ({
                        ...result,
                        items: position.offset || position.cursor
                            ? [...(previous?.items ?? []), ...result.items].slice(-20)
                            : result.items,
                    }));
                }
            } catch (error) {
                if (!request.signal.aborted) {
                    setError(error instanceof Error ? error.message : "Could not load music.");
                }
            } finally {
                if (!request.signal.aborted) {
                    setLoading(false);
                }
            }
        }, source === "search" ? 300 : 0);

        return () => {
            request.abort();
            window.clearTimeout(timer);
        };
    }, [open, source, kind, query, position]);

    const reset = useCallback(() => {
        setPage(null);
        setError(null);
        setPosition({ offset: 0, cursor: null });
    }, []);

    function more() {
        if (page?.next_offset != null || page?.next_cursor) {
            setPosition({ offset: page.next_offset ?? 0, cursor: page.next_cursor });
        }
    }

    return { page, error, loading, reset, more };
}
