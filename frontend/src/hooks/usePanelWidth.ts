import { useEffect, useRef, useState } from "react";

export function usePanelWidth() {
    const ref = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(0);

    useEffect(() => {
        const panel = ref.current;
        if (!panel) return;

        const observer = new ResizeObserver(([entry]) => {
            setWidth(Math.floor(entry.contentRect.width));
        });
        observer.observe(panel);
        return () => observer.disconnect();
    }, []);

    return { ref, width };
}
