import { useEffect, useState } from "react";

import { readCapsule, type HistoryStatus } from "../api/timeCapsule";

interface CapsuleResult<T> {
    url: string;
    revision: number;
    data?: T;
    error?: string;
}

export function useCapsuleData<T>(url: string | null, revision: number) {
    const [result, setResult] = useState<CapsuleResult<T>>();
    useEffect(() => {
        if (!url) return;
        const currentUrl = url;
        const controller = new AbortController();
        readCapsule<T>(currentUrl, controller.signal).then(
            (data) => {
                if (!controller.signal.aborted) setResult({ url: currentUrl, revision, data });
            },
            (error) => {
                const message = error instanceof Error ? error.message : "Could not load history.";
                if (!controller.signal.aborted) setResult({ url: currentUrl, revision, error: message });
            },
        );
        return () => controller.abort();
    }, [url, revision]);

    return result?.url === url && result.revision === revision ? result : undefined;
}

export function useCapsuleUpdates(revision: number | undefined, onChange: () => void) {
    useEffect(() => {
        if (revision === undefined) return;
        const controller = new AbortController();
        async function check() {
            if (document.hidden) return;
            try {
                const status = await readCapsule<HistoryStatus>("/api/time-capsule/status", controller.signal);
                if (!controller.signal.aborted && status.revision !== revision) onChange();
            } catch {
                // Preserve the loaded view during outages and retry on the next tick.
            }
        }
        const timer = window.setInterval(check, 30_000);
        window.addEventListener("focus", check);
        return () => {
            controller.abort();
            window.clearInterval(timer);
            window.removeEventListener("focus", check);
        };
    }, [revision, onChange]);
}
