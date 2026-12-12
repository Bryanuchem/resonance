import type { ListeningPeriod } from "../api/timeCapsule";

export type Interval = "Hour" | "Day" | "Week" | "Month" | "Year";

const dayLabel = new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
});
const monthLabel = new Intl.DateTimeFormat(undefined, {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
});

function periodStart(day: string, interval: Interval, hour = 0) {
    const date = new Date(day + "T00:00:00Z");
    if (interval === "Hour") date.setUTCHours(hour);
    if (interval === "Week") date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
    if (interval === "Month") date.setUTCDate(1);
    if (interval === "Year") date.setUTCMonth(0, 1);
    return date;
}

function advance(date: Date, interval: Interval) {
    switch (interval) {
        case "Hour": return date.setUTCHours(date.getUTCHours() + 1);
        case "Day": return date.setUTCDate(date.getUTCDate() + 1);
        case "Week": return date.setUTCDate(date.getUTCDate() + 7);
        case "Month": return date.setUTCMonth(date.getUTCMonth() + 1);
        case "Year": return date.setUTCFullYear(date.getUTCFullYear() + 1);
    }
}

function formatPeriod(date: Date, interval: Interval) {
    switch (interval) {
        case "Hour": return date.toISOString().slice(11, 16);
        case "Day": return dayLabel.format(date);
        case "Week": return "Week of " + dayLabel.format(date);
        case "Month": return monthLabel.format(date);
        case "Year": return String(date.getUTCFullYear());
    }
}

export function trendIntervals(first: string, last: string, hourly: boolean): Interval[] {
    if (hourly) return ["Hour"];
    const days = (Date.parse(last) - Date.parse(first)) / 86_400_000;
    if (days <= 31) return ["Day", "Week", "Month"];
    if (days <= 120) return ["Week", "Day", "Month"];
    if (days > 36_525) return ["Year"];
    return ["Month", "Week", "Day", "Year"];
}

export function groupActivity(items: ListeningPeriod[], selection: string[], interval: Interval) {
    const names = selection.length ? selection : ["All artists"];
    const start = periodStart(items[0].day, interval);
    const end = periodStart(items[items.length - 1].day, interval, 23);
    const buckets = new Map<number, { label: string; values: number[] }>();

    // Dates arrive in local calendar time. Use UTC math only to step through those labels.
    for (const date = start; date <= end; advance(date, interval)) {
        buckets.set(date.getTime(), {
            label: formatPeriod(date, interval),
            values: names.map(() => 0),
        });
    }
    for (const item of items) {
        const key = periodStart(item.day, interval, item.hour ?? 0).getTime();
        const bucket = buckets.get(key);
        const index = item.artist === null ? 0 : names.indexOf(item.artist);
        if (bucket && index >= 0) bucket.values[index] += item.played_ms;
    }
    return Array.from(buckets.values());
}
