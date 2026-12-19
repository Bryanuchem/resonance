export type Metric = "time" | "plays";
export type Entry = {
    artist: string;
    title: string | null;
    plays: number;
    played_ms: number;
    rank: number | null;
    all_time_rank_time: number;
    all_time_rank_plays: number;
};
export type Series = {
    artist: string;
    title: string | null;
    years: (number | null)[];
    months: (number | null)[];
};
export type Stats = {
    played_ms: number;
    plays: number;
    active_days: number;
    longest_streak: number;
    peak_day: string | null;
    skips: number;
    known_skip: number;
    first_seen_ms: number;
    repeat_ms: number;
    top_five_ms: number;
};
export type Summary = {
    first_day: string | null;
    last_day: string | null;
    range_start: string;
    range_end: string;
    stats: Stats;
    heatmap: number[][];
    artists: Entry[];
    songs: Entry[];
    artist_discoveries?: {
        first_seen: (Entry & { day: string })[];
        rediscovered: (Entry & { day: string; days_since_previous: number })[];
    };
    shelves: { on_repeat: Entry[]; rediscovered: Entry[]; long_time: Entry[] };
    trend: {
        years: string[];
        months: string[];
        observed_months?: string[];
        artists: Series[];
        songs: Series[];
    };
    comparison: null | {
        stats: Stats;
        movers: {
            artist: string;
            plays_change: number;
            played_ms_change: number;
            rank_change: number | null;
            status: "entered" | "left" | "ranked";
        }[];
    };
};
export type Entity = {
    entry: Entry;
    first_seen: string;
    last_seen: string;
    active_days: number;
    active_months: number;
    peak_day: string;
    peak_day_plays: number;
    peak_month: string;
    peak_month_plays: number;
    peak_month_share: number;
    largest_gap_days: number;
    largest_gap_ended_on?: string | null;
    artist_share: number | null;
    artist_rank: number | null;
    songs: Entry[];
    albums: { title: string; played_ms: number; plays: number }[];
    months: { month: string; played_ms: number; plays: number }[];
};
export type Target = {
    artist: string;
    title?: string | null;
    start?: string;
    end?: string;
    weekday?: number;
    hour?: number;
};
