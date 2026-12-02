type IconName = "play" | "pause" | "previous" | "next" | "volume" | "fullscreen";

export function PlayerIcon({ name }: { name: IconName }) {
    return <span className={`player-icon icon-${name}`} aria-hidden="true" />;
}
