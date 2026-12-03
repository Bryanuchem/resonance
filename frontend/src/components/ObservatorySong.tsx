import type { RankedStream } from "../api/observatory";

export type SongCredits = ReadonlyMap<string, string[]>;

function artistLine(artists: string[]) {
    if (artists.length < 2) return artists[0] ?? "";
    return `${artists.slice(0, -1).join(", ")} & ${artists[artists.length - 1]}`;
}

export function displaySong(song: RankedStream, credits: SongCredits) {
    const title = song.title.replace(/^\*\s*/, "");
    const feature = title.match(/\s+\(feat\.?\s+([^()]+)\)$/i);
    const artists = credits.get(song.id) ?? [];
    if (feature && artists.length) {
        const featured = feature[1].split(/,\s*|\s+&\s+/).map((name) => name.toLowerCase());
        const leads = artists.filter((name) => !featured.includes(name.toLowerCase()));
        if (leads.length && artists.length - leads.length === featured.length) {
            return {
                title: title.slice(0, feature.index),
                artists: `${artistLine(leads)} ft ${feature[1]}`,
            };
        }
    }
    return { title, artists: artistLine(artists) };
}

export function ObservatorySong({ song, credits }: { song: RankedStream; credits: SongCredits }) {
    const display = displaySong(song, credits);
    return (
        <span className="observatory-song">
            <span>{display.title}</span>
            {display.artists && <small>{display.artists}</small>}
        </span>
    );
}
