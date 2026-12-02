import { useEffect, useRef } from "react";

import type { PlaybackAction } from "../api/listeningRoom";

export function useRewind(
    trackKey: string | undefined,
    canSeek: boolean,
    canSkipBack: boolean,
    run: (action: PlaybackAction) => void,
) {
    const pending = useRef<number | undefined>(undefined);

    useEffect(() => () => {
        window.clearTimeout(pending.current);
        pending.current = undefined;
    }, [trackKey, canSeek, canSkipBack]);

    return function rewind() {
        if (!canSeek) {
            if (canSkipBack) {
                run({ type: "previous" });
            }
            return;
        }

        if (pending.current !== undefined) {
            window.clearTimeout(pending.current);
            pending.current = undefined;
            if (canSkipBack) {
                run({ type: "previous" });
            } else {
                run({ type: "seek", positionMs: 0 });
            }
            return;
        }

        pending.current = window.setTimeout(() => {
            pending.current = undefined;
            run({ type: "seek", positionMs: 0 });
        }, 350);
    };
}
