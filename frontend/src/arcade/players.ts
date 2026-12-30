import type { Difficulty, Game } from "./types";

export const modes = ["Solo", "Versus", "Teams", "Co-op"] as const;
export const formats = ["Classic", "Hot Seat", "Last Player Standing"] as const;
export const methods = ["Buzzers", "Turns", "Pass & play", "Host"] as const;
export const difficulties: Difficulty[] = ["Easy", "Medium", "Hard", "Expert", "Chaos"];
export const defaultKeys = ["A", "L", "F", "J", "S", "K", "D", "H"];

export interface Settings {
    format: typeof formats[number];
    mode: typeof modes[number];
    method: typeof methods[number];
    game: Game;
    difficulty: Difficulty;
    seconds: number;
    rounds: number;
    clip: number;
    steals: boolean;
    speed: boolean;
    seed: number;
    knowledgePack?: import("./releases").KnowledgePack;
    fromYear?: number;
    toYear?: number;
    chartMode?: import("./types").DeckOptions["chartMode"];
    partyGames?: Game[];
    artistChart?: string;
    poolKey?: string;
}

export interface Player {
    id: string;
    name: string;
    key: string;
    team: string;
}

export interface Profile {
    id: string;
    name: string;
}

export function newPlayer(index: number): Player {
    return { id: "", name: "", key: defaultKeys[index], team: index % 2 ? "Gold" : "Mint" };
}

export function cleanName(name: string) {
    return name.normalize("NFKC").trim().replace(/\s+/g, " ");
}

export function resolvePlayers(rows: Player[], profiles: Profile[], settings: Settings): Player[] {
    const names = new Set<string>();
    const keys = new Set<string>();
    const players = rows.map((row) => {
        const name = cleanName(row.name);
        if (!name) throw new Error("Enter a name for each player.");
        const normalized = name.toLowerCase();
        const existing = profiles.find((entry) => entry.name.toLowerCase() === normalized);
        if (existing && existing.id !== row.id) {
            throw new Error(`Choose ${existing.name} from saved players or use a different name.`);
        }
        if (names.has(normalized)) throw new Error("Give each player a different name.");
        names.add(normalized);
        const key = row.key.toUpperCase();
        if (settings.method === "Buzzers" && settings.mode !== "Solo" && settings.game !== "Music Auction") {
            if (!/^[A-Z0-9]$/.test(key) || keys.has(key)) {
                throw new Error("Use a different letter or digit for each buzzer.");
            }
            keys.add(key);
        }
        return { ...row, key, name, id: existing?.id ?? crypto.randomUUID() };
    });
    if (settings.mode === "Teams" && new Set(players.map((entry) => entry.team)).size < 2) {
        throw new Error("Assign at least one player to each team.");
    }
    return players;
}

export interface Side {
    id: string;
    name: string;
    players: Player[];
}

export function splitSides(players: Player[], mode: Settings["mode"]): Side[] {
    if (mode === "Co-op") return [{ id: "crew", name: "Crew", players }];
    if (mode !== "Teams") {
        return players.map((player) => ({ id: player.id, name: player.name, players: [player] }));
    }
    return ["Mint", "Gold"].map((team) => ({
        id: team,
        name: `Team ${team}`,
        players: players.filter((player) => player.team === team),
    }));
}
