const monthAndDay = new Intl.DateTimeFormat(undefined, {
    month: "long",
    day: "numeric",
    timeZone: "UTC",
});
const fullDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" });

export function localDate(date = new Date()) {
    const digits = [date.getFullYear(), date.getMonth() + 1, date.getDate()];
    return digits.map((value) => String(value).padStart(2, "0")).join("-");
}

export function formatCapsuleDate(day: string, withYear = true) {
    const date = new Date(day + "T00:00:00Z");
    return (withYear ? fullDate : monthAndDay).format(date);
}

export function formatListeningTime(ms: number) {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);

    if (hours) return hours + " hr " + (minutes % 60) + " min";
    if (minutes) return minutes + " min";
    return seconds + " sec";
}

export function formatPlays(plays: number) {
    return plays.toLocaleString() + (plays === 1 ? " play" : " plays");
}

export function moveCapsuleDate(day: string, delta: number) {
    const date = new Date(day + "T12:00:00");
    date.setDate(date.getDate() + delta);
    return localDate(date);
}
