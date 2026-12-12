import type { Artist, Discography, Editions, RecordingCredits, ReleaseGroup } from "../api/musicUniverse";

const artists: Artist[] = [
    ["Morrowfield", "Alternative pop duo"],
    ["Hollow Coast", "Dream pop band"],
    ["Fern Atlas", "Producer and songwriter"],
    ["Cinder Radio", "Electronic duo"],
    ["Bracken Vale", "Singer-songwriter"],
    ["Elio West", "Vocalist"],
    ["Nora Alder", "Keyboardist"],
].map(([name, description], index) => ({ name, description, id: `demo-${index}` }));

function release(title: string, date: string, kind: string, ...credits: Artist[]) {
    return { id: `demo-${title}`, title, date, kind, artists: credits };
}

const [duo, coast, fern, radio, vale, elio, nora] = artists;

export function demoCredits(id: string, title: string): RecordingCredits {
    const featured = id === "demo-recording-Paper Moons";
    return {
        recording: {
            id,
            title,
            credits: featured ? [
                { artist: fern, label: "producer" },
                { artist: nora, label: "instrument (piano)" },
            ] : [],
        },
        works: featured ? [{
            id: "demo-work-Paper Moons",
            title: "Paper Moons",
            credits: [
                { artist: elio, label: "writer" },
                { artist: nora, label: "writer" },
            ],
        }] : [],
    };
}

const releases = [
    release("Tidal Maps", "2024-03-19", "Album", duo),
    release("Paper Moons", "2023-06-10", "Single", duo, fern),
    release("Night Ferry", "2023-10-04", "Single", coast, duo),
    release("After the Rain", "2025-04-30", "EP", duo, vale),
    release("Signal Drift", "2025-11-07", "Single", radio, duo),
    release("Low Harbour", "2024-04-02", "Album", coast),
    release("Antenna", "2023-07-16", "Single", radio, fern),
    release("Green Hour", "2024-05-23", "Single", vale, elio),
    release("Floodlights", "2025-07-14", "Single", nora, coast),
];

export function demoDiscography(artist = duo): Discography {
    const groups = releases.filter((item) => item.artists.includes(artist));
    const members = [elio, nora];
    const related = artist === duo ? members : members.includes(artist) ? [duo] : [];
    return {
        artist,
        groups,
        relationships: related.map((person) => ({ artist: person, label: "band membership" })),
        total: groups.length,
    };
}

export function demoEditions(group: ReleaseGroup): Editions {
    const titles = group.title === "Tidal Maps"
        ? ["A Map of Quiet", "Paper Moons", "Amber Sky"]
        : [group.title];
    return {
        total: 1,
        releases: [{
            ...group,
            id: `${group.id}-edition`,
            labels: ["Lantern Records"],
            country: "",
            recordings: titles.map((title) => ({
                id: `demo-recording-${title}`,
                title,
                artists: releases.find((row) => row.title === title)?.artists ?? group.artists,
            })),
        }],
    };
}
