export const games = [
    "Music IQ",
    "Chart Wars",
    "Name That Tune",
    "Who Sang It",
    "One Second Challenge",
    "Music Auction",
    "Party Mix",
] as const;

export type Game = typeof games[number];
export type Difficulty = "Easy" | "Medium" | "Hard" | "Expert" | "Chaos";

export interface Recording {
    id: string;
    title: string;
    artist: string;
    genre: string;
    year: number | null;
    source: string;
    file?: File;
    duration?: number;
    melody?: number[];
    favourite?: boolean;
    plays?: number;
    discovered?: string;
    lastPlayed?: string;
}

export interface Question {
    id: string;
    game: Game;
    category: string;
    prompt: string;
    choices: string[];
    answer: string;
    explanation: string;
    source: string;
    sourceUrl?: string;
    hint: string;
    recording?: Recording;
    chartEvidence?: { metric: "positions" | "community listens" | "plays"; rows: { label: string; value: number; sourceUrl?: string }[] };
}

export interface PoolFilters {
    artist?: string;
    genre?: string;
    fromYear?: number;
    toYear?: number;
    familiarity?: "All" | "Favourites" | "Frequent" | "Deep cuts" | "Forgotten";
    discoveredFrom?: string;
    discoveredTo?: string;
    lastPlayedFrom?: string;
    lastPlayedTo?: string;
}

export interface DeckOptions {
    game: Game;
    rounds: number;
    seed: number;
    recordings: Recording[];
    filters?: PoolFilters;
    knowledgePack?: import("./releases").KnowledgePack;
    fromYear?: number;
    toYear?: number;
    difficulty?: Difficulty;
    chartMode?: "Historical positions" | "Community listens" | "Artist catalogue" | "Practice chart" | "Imported snapshot";
    artistChart?: string;
    importedChart?: import("./chartPacks").ChartPack;
    partyGames?: Game[];
}
