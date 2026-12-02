import type { ListeningMode } from "../api/listeningRoom";

interface ListeningModeSelectorProps {
    mode: ListeningMode;
    spotifyAvailable: boolean;
    onChange: (mode: ListeningMode) => void;
}

export function ListeningModeSelector({
    mode,
    spotifyAvailable,
    onChange,
}: ListeningModeSelectorProps) {
    return (
        <div className="mode-selector" role="group" aria-label="Listening source">
            <button
                type="button"
                aria-pressed={mode === "demo"}
                onClick={() => onChange("demo")}
            >
                Demo
            </button>
            <button
                type="button"
                aria-pressed={mode === "spotify"}
                disabled={!spotifyAvailable}
                onClick={() => onChange("spotify")}
            >
                Spotify
            </button>
        </div>
    );
}
