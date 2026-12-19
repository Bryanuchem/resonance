import type { Metric } from "../api/capsuleInsights";
import { formatListeningTime } from "./capsuleDate";

const n = (value: number) => value.toLocaleString();
export const valueLabel = (value: number, metric: Metric) =>
    metric === "time" ? formatListeningTime(value) : n(value) + " plays";
export const label = (entry: { artist: string; title: string | null }) =>
    entry.title ? entry.title + " · " + entry.artist : entry.artist;
