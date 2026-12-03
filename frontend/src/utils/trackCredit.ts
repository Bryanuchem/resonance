export function formatTrackCredit(title: string, fallback: string, artists?: string[]) {
    const names = artists?.length ? artists : [fallback];
    const feature = title.match(/\s*\((?:feat|ft)\.?\s+([^()]+)\)|\s+(?:feat|ft)\.?\s+(.+)$/i);
    if (!feature) {
        return { song: title, credit: joinArtists(names) };
    }

    const featureText = (feature[1] ?? feature[2]).trim();
    const mentions = featureText.toLowerCase();
    const lead = names.filter((name) => !mentions.includes(name.toLowerCase()));
    const guests = names.filter((name) => !lead.includes(name));
    if (!lead.length) {
        return { song: title, credit: joinArtists(names) };
    }

    const leadCredit = lead.length > 2 ? lead.join(", ") : joinArtists(lead);
    const guestCredit = guests.length ? joinArtists(guests) : featureText;
    return {
        song: title.replace(feature[0], "").trim(),
        credit: `${leadCredit} ft ${guestCredit}`,
    };
}

export function joinArtists(names: string[]): string {
    return names.length < 2
        ? (names[0] ?? "")
        : `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}`;
}
