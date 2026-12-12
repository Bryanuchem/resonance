import type { PoolFilters, Recording } from "./types";

// Original short motifs. The titles, artists and listening profiles are fictional.
const motifs: [string, string, string, number, number[]][] = [
    ["Night Ferry", "Hollow Coast", "House", 2023, [57, 60, 64, 67, 62, 64, 60, 55]],
    ["Blue Windows", "The Lantern Hours", "Ambient", 2024, [72, 71, 67, 64, 60, 64, 67, 71]],
    ["Signal Fire", "Morrowfield", "House", 2022, [50, 50, 62, 57, 65, 64, 62, 53]],
    ["Amber Skies", "Pale August", "Soul", 2020, [65, 69, 72, 74, 76, 74, 69, 67]],
    ["Paper Kites", "Morrowfield", "Ambient", 2020, [79, 74, 71, 74, 76, 71, 67, 71]],
    ["High Water", "Hollow Coast", "House", 2024, [48, 55, 60, 48, 51, 58, 63, 55]],
    ["Bloom", "Pale August", "Soul", 2021, [58, 62, 65, 62, 63, 67, 70, 72]],
    ["Fast Forward", "North Echo", "House", 2023, [62, 74, 62, 74, 65, 77, 67, 79]],
    ["Open Roads", "North Echo", "Ambient", 2021, [55, 62, 59, 67, 64, 59, 55, 50]],
    ["Sunroom", "The Lantern Hours", "Soul", 2024, [60, 64, 69, 67, 65, 64, 62, 64]],
    ["Sea Glass", "Pale August", "Ambient", 2023, [84, 76, 79, 72, 74, 69, 67, 72]],
    ["After Hours", "Morrowfield", "Soul", 2022, [53, 56, 60, 63, 60, 56, 55, 53]],
];

export const demoRecordings: Recording[] = motifs.map(([title, artist, genre, year, melody], index) => ({
    id: "demo-" + index,
    title, artist, genre, year, melody,
    source: "Original Resonance motif · fictional artist",
    favourite: index % 2 === 0,
    plays: [2, 11, 45, 38, 3, 6, 20, 1, 24, 32, 2, 48][index],
    discovered: year + "-04-01",
    lastPlayed: year + "-12-10",
}));

export function localRecordings(files: File[]): Recording[] {
    const unique = new Map<string, Recording>();
    for (const file of files) {
        if (!file.size || !/\.(mp3|wav|flac|m4a|ogg|opus)$/i.test(file.name)) continue;
        const base = file.name.replace(/\.[^.]+$/, "").trim();
        const parts = base.split(" - ");
        const artist = parts.length > 1 ? parts.shift()!.trim() : "";
        const title = parts.join(" - ").trim();
        const id = "local-" + (artist + " / " + title).toLowerCase();
        if (!title || unique.has(id)) continue;
        unique.set(id, {
            id, artist, title, file,
            genre: "", year: null, source: "Local selection · file name",
        });
    }
    return [...unique.values()];
}

function inPeriod(value: string | undefined, from?: string, to?: string) {
    if (!from && !to) return true;
    return !!value && (!from || value >= from) && (!to || value <= to);
}

export function eligibleRecordings(pool: Recording[], filters: PoolFilters = {}) {
    const latest = pool.reduce((last, item) =>
        item.lastPlayed && item.lastPlayed > last ? item.lastPlayed : last, "");

    return pool.filter((track) => {
        if (filters.artist && track.artist !== filters.artist) return false;
        if (filters.genre && track.genre !== filters.genre) return false;
        if (filters.fromYear && (!track.year || track.year < filters.fromYear)) return false;
        if (filters.toYear && (!track.year || track.year > filters.toYear)) return false;
        if (!inPeriod(track.discovered, filters.discoveredFrom, filters.discoveredTo)) return false;
        if (!inPeriod(track.lastPlayed, filters.lastPlayedFrom, filters.lastPlayedTo)) return false;

        switch (filters.familiarity) {
            case "Favourites": return track.favourite;
            case "Frequent": return (track.plays ?? 0) >= 20;
            case "Deep cuts": return track.plays !== undefined && track.plays <= 3;
            case "Forgotten": {
                if (!track.lastPlayed || (track.plays ?? 0) < 10) return false;
                return Date.parse(latest) - Date.parse(track.lastPlayed) >= 365 * 86_400_000;
            }
            default: return true;
        }
    });
}
