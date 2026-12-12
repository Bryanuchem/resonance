export interface Listen {
    ended_at: string;
    title: string;
    artist: string | null;
    album: string | null;
    played_ms: number;
    skipped: boolean | null;
}

export interface ImportReport {
    id: string;
    filename: string;
    status: "imported" | "review";
    imported: number;
    duplicates: number;
    rejected: number;
    issue: string | null;
    can_import_valid: boolean;
}

export interface DayMemory {
    day: string;
    streams: number;
    played_ms: number;
    highlight: Listen;
    highlight_plays: number;
    highlight_played_ms: number;
}

export interface HistoryStatus {
    revision: number;
    imports_paused: boolean;
}

export interface HistoryOverview extends HistoryStatus {
    first_day: string | null;
    last_day: string | null;
    memories: DayMemory[];
    nearby_day: string | null;
    reports: ImportReport[];
}

export interface HistoryTotal {
    label: string;
    played_ms: number;
    plays?: number | null;
    title?: string;
    artist?: string;
}

export interface ListeningPeriod {
    day: string;
    hour: number | null;
    artist: string | null;
    played_ms: number;
    plays: number;
}

export interface HistoryPage {
    streams: number;
    played_ms: number;
    months: HistoryTotal[];
    artists: HistoryTotal[];
    tracks: HistoryTotal[];
    albums: HistoryTotal[];
    activity: ListeningPeriod[];
    listens: Listen[];
    offset: number;
    available_artists: string[];
}

export interface HistoryFilters {
    start: string;
    end: string;
    artist: string;
    compare: string;
}

const baseUrl = "/api/time-capsule";

export function capsuleUrl(path: string, filters: Record<string, string>) {
    const params = new URLSearchParams({ zone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    for (const [key, value] of Object.entries(filters)) {
        if (value) params.set(key, value);
    }
    return baseUrl + path + "?" + params;
}

async function request(url: string, init?: RequestInit) {
    const response = await fetch(url, { ...init, cache: "no-store" });
    if (!response.ok) {
        const body = await response.json().catch(() => null);
        const fallback = "Time Capsule could not complete the request.";
        throw new Error(typeof body?.detail === "string" ? body.detail : fallback);
    }
    return response;
}

export async function readCapsule<T>(url: string, signal: AbortSignal): Promise<T> {
    return (await request(url, { signal })).json();
}

export async function scanCapsuleInbox(review?: string) {
    const query = review ? "?" + new URLSearchParams({ review }) : "";
    await request(baseUrl + "/imports/scan" + query, {
        method: "POST",
        headers: { "X-Resonance-Action": "history-import" },
    });
}

export async function exportCapsuleHistory() {
    const response = await request(baseUrl + "/history/export", {
        method: "POST",
        headers: { "X-Resonance-Action": "history-export" },
    });
    return response.blob();
}

export async function clearCapsuleHistory(revision: number, confirmation: string) {
    await request(baseUrl + "/history", {
        method: "DELETE",
        headers: {
            "Content-Type": "application/json",
            "X-Resonance-Action": "history-clear",
        },
        body: JSON.stringify({ revision, confirmation }),
    });
}

export async function resumeCapsuleImports(revision: number) {
    await request(baseUrl + "/imports/resume?revision=" + revision, {
        method: "POST",
        headers: { "X-Resonance-Action": "history-resume" },
    });
}
