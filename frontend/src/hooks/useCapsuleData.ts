import { useEffect, useState } from "react";

import { readCapsule } from "../api/timeCapsule";

interface CapsuleResult<T> {
    url: string;
    data?: T;
    error?: string;
}

export function useCapsuleData<T>(url: string | null, revision: number) {
    const [result, setResult] = useState<CapsuleResult<T>>();
    useEffect(() => {
        if (!url) return;
        const currentUrl = url;
        const controller = new AbortController();
        let updating = false;

        async function refresh() {
            if (updating) return;
            updating = true;
            try {
                const data = await readCapsule<T>(currentUrl, controller.signal);
                if (!controller.signal.aborted) setResult({ url: currentUrl, data });
            } catch (error) {
                if (!controller.signal.aborted) {
                    const message = error instanceof Error ? error.message : "Could not load history.";
                    setResult({ url: currentUrl, error: message });
                }
            } finally {
                updating = false;
            }
        }

        void refresh();
        const timer = window.setInterval(() => void refresh(), 30_000);
        window.addEventListener("focus", refresh);
        return () => {
            controller.abort();
            window.clearInterval(timer);
            window.removeEventListener("focus", refresh);
        };
    }, [url, revision]);

    return result?.url === url ? result : undefined;
}
