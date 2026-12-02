import { useEffect, useState } from "react";

import { fetchHealth } from "../api/health";

type ApiHealth = "checking" | "online" | "offline";

export function useApiHealth(): ApiHealth {
    const [health, setHealth] = useState<ApiHealth>("checking");

    useEffect(() => {
        const controller = new AbortController();

        fetchHealth(controller.signal)
            .then(() => setHealth("online"))
            .catch(() => {
                if (!controller.signal.aborted) {
                    setHealth("offline");
                }
            });

        return () => controller.abort();
    }, []);

    return health;
}
