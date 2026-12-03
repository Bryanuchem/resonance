import { useEffect, useState } from "react";

type LoadState<T> =
    | { status: "idle" | "loading" }
    | { status: "ready"; data: T }
    | { status: "error"; message: string };

export function useObservatory<T>(
    request: ((signal: AbortSignal) => Promise<T>) | null,
    delay = 0,
    revision = 0,
    pollWhile?: (data: T) => boolean,
): LoadState<T> {
    const [result, setResult] = useState<{
        request: typeof request;
        revision: number;
        state: LoadState<T>;
    }>();

    useEffect(() => {
        if (!request) return;
        const load = request;
        const controller = new AbortController();
        let timer: number;
        async function refresh() {
            try {
                const data = await load(controller.signal);
                if (!controller.signal.aborted) {
                    setResult({ request, revision, state: { status: "ready", data } });
                    if (pollWhile?.(data)) timer = window.setTimeout(refresh, 2500);
                }
            } catch (error) {
                if (!controller.signal.aborted) {
                    const message = error instanceof Error ? error.message : "Could not load Observatory.";
                    setResult({ request, revision, state: { status: "error", message } });
                }
            }
        }
        timer = window.setTimeout(refresh, delay);
        return () => {
            window.clearTimeout(timer);
            controller.abort();
        };
    }, [request, delay, revision, pollWhile]);

    if (!request) return { status: "idle" };
    return result?.request === request && result.revision === revision ? result.state : { status: "loading" };
}
