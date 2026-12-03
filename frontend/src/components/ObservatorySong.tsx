import type { RankedStream } from "../api/observatory";
import { joinArtists } from "../utils/trackCredit";

export type SongCredits = ReadonlyMap<string, string[]>;

function parseArtistNames(credit: string) {
    return credit.trim().split(/,\s*|\s+&\s+/).map((name) => name.toLowerCase());
}

export function displaySong(song: RankedStream, credits: SongCredits) {
    const title = song.title.replace(/^\*\s*/, "");
    const feature = title.match(/\s+\((?:([^()]+?)\s+)?(?:feat|ft)\.?\s+([^()]+)\)/i);
    const artists = credits.get(song.id) ?? [];
    if (feature && artists.length) {
        const featured = parseArtistNames(feature[2]);
        const guests = artists.filter((name) => featured.includes(name.toLowerCase()));
        const leads = artists.filter((name) => !featured.includes(name.toLowerCase()));
        const inlineLeads = feature[1] ? parseArtistNames(feature[1]) : undefined;
        const inlineMatches = !inlineLeads || (
            leads.length === inlineLeads.length && leads.every((name) => inlineLeads.includes(name.toLowerCase()))
        );
        if (leads.length && guests.length === featured.length && inlineMatches) {
            const suffix = title.slice((feature.index ?? 0) + feature[0].length);
            const soundtrackSuffix = inlineLeads && /^\s*-\s*Spider-Verse Remix\s*\(Spider-Man:/i.test(suffix);
            return {
                title: `${title.slice(0, feature.index)}${soundtrackSuffix ? "" : suffix}`.trim(),
                artists: `${joinArtists(leads)} ft ${joinArtists(guests)}`,
            };
        }
    }
    return { title, artists: joinArtists(artists) };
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
