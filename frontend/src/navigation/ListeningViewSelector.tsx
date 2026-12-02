export const listeningViews = [
    { id: "cinema", name: "Cinema" },
    { id: "vinyl", name: "Vinyl" },
    { id: "minimal", name: "Minimal" },
    { id: "ambient", name: "Ambient" },
    { id: "desktop", name: "Desktop" },
] as const;

export type ListeningView = (typeof listeningViews)[number]["id"];

interface ListeningViewSelectorProps {
    view: ListeningView;
    onChange: (view: ListeningView) => void;
}

export function ListeningViewSelector({ view, onChange }: ListeningViewSelectorProps) {
    return (
        <div className="view-selector" role="group" aria-label="Listening Room view">
            {listeningViews.map(({ id, name }) => (
                <button
                    key={id}
                    type="button"
                    aria-pressed={view === id}
                    onClick={() => onChange(id)}
                >
                    {name}
                </button>
            ))}
        </div>
    );
}
