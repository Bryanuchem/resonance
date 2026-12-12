import { useEffect, useMemo, useRef, useState } from "react";
import { LineChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { init, use } from "echarts/core";
import { SVGRenderer } from "echarts/renderers";

import type { ListeningPeriod } from "../api/timeCapsule";
import { formatListeningTime } from "../utils/capsuleDate";
import { groupActivity, trendIntervals, type Interval } from "../utils/capsuleTrend";

use([LineChart, GridComponent, TooltipComponent, SVGRenderer]);

interface TrendProps {
    items: ListeningPeriod[];
    selected: string[];
}

export default function CapsuleTrend({ items, selected }: TrendProps) {
    const surface = useRef<HTMLDivElement>(null);
    const intervals = trendIntervals(items[0].day, items[items.length - 1].day, items[0].hour !== null);
    const [group, setGroup] = useState<Interval>(intervals[0]);
    const interval = intervals.includes(group) ? group : intervals[0];
    const names = useMemo(() => selected.length ? selected : ["All artists"], [selected]);
    const points = useMemo(() => groupActivity(items, names, interval), [items, names, interval]);
    const minutes = interval === "Hour" || points.every((point) => point.values.every((ms) => ms < 3_600_000));
    const unit = minutes ? 60_000 : 3_600_000;
    const unitName = minutes ? "min" : "h";

    useEffect(() => {
        if (!surface.current) return;
        const chart = init(surface.current, undefined, { renderer: "svg" });
        chart.setOption({
            animation: false,
            color: ["#f8ae83", "#7edad5"],
            grid: { left: 8, right: 22, top: 20, bottom: 12, containLabel: true },
            tooltip: {
                trigger: "axis",
                confine: true,
                renderMode: "richText",
                valueFormatter: (value: number) => formatListeningTime(Math.round(value * unit)),
            },
            xAxis: {
                type: "category",
                boundaryGap: true,
                data: points.map(({ label }) => label),
                axisLabel: { color: "#c1adb8", hideOverlap: true, showMaxLabel: false },
            },
            yAxis: {
                type: "value",
                min: 0,
                axisLabel: { color: "#c1adb8", formatter: "{value} " + unitName },
                splitLine: { lineStyle: { color: "#453441" } },
            },
            series: names.map((name, index) => ({
                type: "line",
                name,
                data: points.map(({ values }) => values[index] / unit),
                showSymbol: points.length <= 24,
                lineStyle: { width: 2.5, type: index === 0 ? "solid" : "dashed" },
                areaStyle: names.length === 1 ? { opacity: 0.12 } : undefined,
            })),
        });
        const observer = new ResizeObserver(() => chart.resize());
        observer.observe(surface.current);
        return () => {
            observer.disconnect();
            chart.dispose();
        };
    }, [points, names, unit, unitName]);

    return (
        <section className="capsule-card" aria-labelledby="capsule-trend-heading">
            <div className="capsule-chart-heading">
                <h3 id="capsule-trend-heading">Listening trend</h3>
                {intervals.length > 1 && (
                    <label>
                        Group by{" "}
                        <select value={interval} onChange={(event) => setGroup(event.target.value as Interval)}>
                            {intervals.map((value) => <option key={value}>{value}</option>)}
                        </select>
                    </label>
                )}
            </div>
            <div className="capsule-legend">
                {names.map((name) => <span key={name}>{name}</span>)}
            </div>
            <div
                className="capsule-trend"
                ref={surface}
                role="img"
                aria-label={"Listening time by " + interval.toLowerCase() + " for " + names.join(" and ")}
            />
            <details>
                <summary>Listening totals by {interval.toLowerCase()}</summary>
                <div className="capsule-periods">
                    <table>
                        <thead>
                            <tr>
                                <th scope="col">{interval}</th>
                                {names.map((name) => <th key={name} scope="col">{name}</th>)}
                            </tr>
                        </thead>
                        <tbody>
                            {points.map(({ label, values }) => (
                                <tr key={label}>
                                    <th scope="row">{label}</th>
                                    {values.map((value, index) => (
                                        <td key={names[index]}>{formatListeningTime(value)}</td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </details>
        </section>
    );
}
