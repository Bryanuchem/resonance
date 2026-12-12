const icons: Record<string, string> = {
    "/": "M3 15v-3a9 9 0 0 1 18 0v3M3 13h4v7H5a2 2 0 0 1-2-2zM21 13h-4v7h2a2 2 0 0 0 2-2z",
    "/time-capsule": "M3 5v5h5M3 10a9 9 0 1 1 1 7M12 7v5l3 2",
    "/playlist-studio": "M3 5h17M3 10h10M3 15h6M18 18V9l4 2M18 18a3 2.5 0 1 1-6 0 3 2.5 0 0 1 6 0",
    "/music-universe": "M7 8l9-2M6 10l5 7m3 0 4-9M8 8a3 3 0 1 1-6 0 3 3 0 1 1 6 0"
        + "M22 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M15 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
    "/observatory": "M3 4v16h18M6 15l5-6 4 3 6-8M17 4h4v4",
    "/arcade": "M7 6h10c3 0 4 4 5 11 0 3-3 3-5 0l-1-2H8l-1 2c-2 3-5 3-5 0C3 10 4 6 7 6Z"
        + "M6 11h4m-2-2v4m7-2h.2M18 9h.2",
};

export function RoomIcon({ path }: { path: string }) {
    return (
        <svg
            aria-hidden="true"
            className="room-symbol"
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.65"
        >
            <path d={icons[path]} />
        </svg>
    );
}
