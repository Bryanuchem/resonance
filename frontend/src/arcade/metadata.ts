import type { Recording } from "./types";

function optionalDate(value: unknown): string | undefined {
    if (value === undefined) return;
    if (typeof value !== "string" || !/^\d{4}-\d\d-\d\d$/.test(value)
        || !Number.isFinite(Date.parse(value))
        || new Date(value).toISOString().slice(0, 10) !== value) {
        throw new Error("Use a valid date in YYYY-MM-DD format.");
    }
    return value;
}

function optionalText(value: unknown) {
    if (value === undefined) return;
    if (typeof value !== "string" || !value.trim() || value.length > 250) {
        throw new Error("Track, artist and genre names must contain 1 to 250 characters.");
    }
    return value.trim();
}

function annotate(track: Recording, fields: Record<string, unknown>) {
    const { year, plays, favourite } = fields;
    if (year !== undefined && (typeof year !== "number" || !Number.isInteger(year)
        || year < 1000 || year > 9999)) {
        throw new Error("Release years must be four-digit numbers.");
    }
    if (plays !== undefined && (typeof plays !== "number" || !Number.isSafeInteger(plays) || plays < 0)) {
        throw new Error("Play counts must be whole numbers of zero or more.");
    }
    if (favourite !== undefined && typeof favourite !== "boolean") {
        throw new Error("Set favourite to true or false.");
    }
    const discovered = optionalDate(fields.discovered);
    const lastPlayed = optionalDate(fields.lastPlayed);
    if (discovered && lastPlayed && lastPlayed < discovered) {
        throw new Error("Last played must be on or after discovery.");
    }
    return {
        ...track,
        title: optionalText(fields.title) ?? track.title,
        artist: optionalText(fields.artist) ?? track.artist,
        genre: optionalText(fields.genre) ?? track.genre,
        source: "Local selection · manually supplied notes",
        year: year ?? track.year,
        plays, favourite, discovered, lastPlayed,
    };
}

// Match an independently curated manifest to the files already chosen in this tab.
export function applyNotes(pool: Recording[], text: string) {
    const list: unknown = JSON.parse(text);
    if (!Array.isArray(list)) throw new Error("Choose a JSON list of local track notes.");
    const byFile = new Map<string, string>();
    for (const track of pool) {
        if (track.file) {
            const name=track.file.webkitRelativePath || track.file.name;
            byFile.set(name, byFile.has(name) ? "" : track.id);
        }
    }
    const notes = new Map<string, Record<string, unknown>>();
    for (const row of list) {
        const id = row && typeof row.file === "string" && byFile.get(row.file);
        if (!id) throw new Error("Each entry must match a file selected for this game.");
        if (notes.has(id)) throw new Error("Use one entry per file.");
        notes.set(id, row);
    }
    if (!notes.size) throw new Error("Add at least one file to your list.");
    return pool.map((track) => {
        const fields = notes.get(track.id);
        return fields ? annotate(track, fields) : track;
    });
}
