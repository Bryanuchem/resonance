import { useMemo } from "react";
import { type EChartsCoreOption } from "echarts/core";
import { ObservatoryChart } from "./ObservatoryChart";
import type { ArtistPerformance } from "../api/observatory";

const monthLabel = new Intl.DateTimeFormat(undefined, { month: "short", year: "numeric", timeZone: "UTC" });
const numbers = new Intl.NumberFormat();
const axisNumbers = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });

export function ObservatoryTrend({
    artists,
    chart = true,
    fictional = false,
}: {
    artists: ArtistPerformance[];
    chart?: boolean;
    fictional?: boolean;
}) {
    const months = useMemo(() => {
        const known = artists.flatMap((artist) => artist.trend.map((point) => point.month)).sort();
        if (!known.length) return [];

        const current = new Date(known[0]);
        const last = new Date(known[known.length - 1]);
        const calendar: string[] = [];
        while (current <= last) {
            calendar.push(current.toISOString().slice(0, 10));
            current.setUTCMonth(current.getUTCMonth() + 1);
        }
        return calendar;
    }, [artists]);
    const series = useMemo(() => artists.map(({ artist, trend }) => ({
        name: artists.some(({ artist: other }) => other.id !== artist.id && other.name === artist.name)
            ? `${artist.name} · ${artist.id.slice(-8)}`
            : artist.name,
        counts: new Map(trend.map(({ month, streams }) => [month, streams])),
    })), [artists]);

    const options = useMemo<EChartsCoreOption>(() => ({
        animation: false,
        aria: { enabled: true, decal: { show: true } },
        backgroundColor: "transparent",
        color: ["#006f70", "#245dc1", "#a34619", "#6948a1", "#9a3d65", "#446522"],
        grid: { top: 52, left: 15, right: 20, bottom: 14, containLabel: true },
        legend: { type: "scroll", top: 4, textStyle: { color: "#33455c" } },
        tooltip: { trigger: "axis", renderMode: "richText" },
        xAxis: {
            type: "category",
            data: months.map((month) => monthLabel.format(new Date(month))),
        },
        yAxis: {
            type: "value",
            minInterval: 1,
            axisLabel: { formatter: (value: number) => axisNumbers.format(value) },
        },
        series: series.map(({ name, counts }) => ({
            type: "line",
            name,
            data: months.map((month) => counts.get(month) ?? null),
            showSymbol: true,
            connectNulls: false,
        })),
    }), [months, series]);

    return (
        <section className="observatory-panel" aria-labelledby="trend-heading">
            <h2 id="trend-heading">
                {fictional ? "Fictional monthly song streams" : chart ? "Monthly Top 200 chart streams" : "Monthly imported song streams"}
            </h2>
            {months.length ? (
                <>
                    <ObservatoryChart className="observatory-chart" option={options} />
                    <details>
                        <summary>Monthly counts</summary>
                        <div className="observatory-table">
                            <table>
                                <thead>
                                    <tr>
                                        <th scope="col">Month</th>
                                        {series.map(({ name }, index) => (
                                            <th key={artists[index].artist.id} scope="col">{name}</th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {months.map((month) => (
                                        <tr key={month}>
                                            <th scope="row">{monthLabel.format(new Date(month))}</th>
                                            {series.map(({ counts }, index) => (
                                                <td key={artists[index].artist.id}>
                                                    {counts.has(month) ? numbers.format(counts.get(month)!) : "—"}
                                                </td>
                                            ))}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </details>
                </>
            ) : <p>No stream observations for the selected filters.</p>}
        </section>
    );
}
