import type { RankedStream } from "../api/observatory";
import { joinArtists } from "../utils/trackCredit";

export type SongCredits = ReadonlyMap<string, string[]>;

function parseArtistNames(credit: string) {
    return credit.trim().split(/,\s*|\s+&\s+/).map((name) => name.toLowerCase());
}

export function displaySong(song: RankedStream, credits: SongCredits) {
    const title = song.title
        .replace(/^\*\s*/, "")
        .replace(/\s+\(with\s+[^()]+\)/gi, "")
        .replace(/\s+(?:[-–—]\s*Bonus Track|\(Bonus Track\))\s*$/i, "")
        .replace(/\s+(?:[-–—]\s+)?Remix\s*$/i, " (Remix)");
    const feature = title.match(/\s+\((?:([^()]+?)\s+)?(?:feat|ft)\.?\s+([^()]+)\)/i);
    const artists = credits.get(song.id) ?? [];
    if (feature) {
        const suffix = title.slice((feature.index ?? 0) + feature[0].length);
        const soundtrackSuffix = feature[1] && /^\s*-\s*Spider-Verse Remix\s*\(Spider-Man:/i.test(suffix);
        const cleanTitle = `${title.slice(0, feature.index)}${soundtrackSuffix ? "" : suffix}`.trim();
        const featured = parseArtistNames(feature[2]);
        const guests = artists.filter((name) => featured.includes(name.toLowerCase()));
        const leads = artists.filter((name) => !featured.includes(name.toLowerCase()));
        const inlineLeads = feature[1] ? parseArtistNames(feature[1]) : undefined;
        const inlineMatches = !inlineLeads || (
            leads.length === inlineLeads.length && leads.every((name) => inlineLeads.includes(name.toLowerCase()))
        );
        if (leads.length && guests.length === featured.length && inlineMatches) {
            return {
                title: cleanTitle,
                artists: `${joinArtists(leads)} ft ${joinArtists(guests)}`,
            };
        }
        return { title: cleanTitle, artists: joinArtists(artists) };
    }
    const featurePair = artists.length === 2 && (song.title.startsWith("*") || song.credit === "feature");
    return { title, artists: featurePair ? artists.join(" ft ") : joinArtists(artists) };
}

export function ObservatorySong({ song, credits }: {
    song: RankedStream;
    credits: SongCredits;
}) {
    const display = displaySong(song, credits);
    return (
        <span className="observatory-song" data-observatory-song-id={song.id}>
            <span>{display.title}</span>
            <small>{display.artists || (credits.has(song.id) ? "Artist credits unavailable" : "Checking credits…")}</small>
        </span>
    );
}
