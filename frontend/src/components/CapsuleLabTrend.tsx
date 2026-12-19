import { usePanelWidth } from "../hooks/usePanelWidth";
import { useState } from "react";
import type { Metric, Series, Target } from "../api/capsuleInsights";
import { label, valueLabel } from "../utils/capsuleInsights";

const colors = [
    "#ffb491",
    "#89deca",
    "#d9a6f2",
    "#deb47c",
    "#d68eb2",
    "#8aaad0",
    "#b7c685",
    "#a194c9",
    "#77a5a2",
    "#bd9b8d",
];
const periodEnd = (period: string) =>
    period.length === 4
        ? period + "-12-31"
        : new Date(Date.UTC(Number(period.slice(0, 4)), Number(period.slice(5)), 0))
              .toISOString()
              .slice(0, 10);
const periodStart = (period: string) => (period.length === 4 ? period + "-01-01" : period + "-01");

export function Trend({
    heading,
    series,
    periods,
    group,
    metric,
    onOpen,
    onZoom,
}: {
    heading: string;
    series: Series[];
    periods: string[];
    group: "years" | "months";
    metric: Metric;
    onOpen: (target: Target) => void;
    onZoom?: (year: string) => void;
}) {
    const [focus, setFocus] = useState<string | null>(null);
    const maximum = Math.max(1, ...series.map((s) => Math.max(0, ...s[group].map((v) => v ?? 0))));
    const unit = metric === "plays" ? 1 : maximum >= 3600000 ? 3600000 : 60000;
    const ceiling = Math.ceil(maximum / unit / 4) * 4 || 4;
    const { ref, width } = usePanelWidth();
    const chartWidth = Math.max(300, Math.min(width, 960));
    const plotWidth = chartWidth - 110;
    const ticks = Math.max(1, Math.floor(plotWidth / (group === "years" ? 52 : 84)));
    const labelEvery = Math.ceil((periods.length - 1) / ticks) || 1;
    const x = (i: number) =>
        70 + plotWidth * (periods.length < 2 ? 0.5 : i / (periods.length - 1));
    const y = (v: number) => 236 - (196 * v) / (ceiling * unit);
    if (!periods.length || !series.length) return null;
    return (
        <section ref={ref} className="capsule-card lab-chart">
            <h3>{heading}</h3>
            <p>
                Top {series.length} across the selected range.{" "}
                {metric === "plays"
                    ? "Play count"
                    : unit === 3600000
                      ? "Listening time (hours)"
                      : "Listening time (minutes)"}
                . Gaps indicate periods outside recorded coverage.
            </p>
            <svg
                viewBox={`0 0 ${chartWidth} 282`}
                role="img"
                aria-label={heading + " line chart by " + (group === "years" ? "year" : "month")}
            >
                {[0, 1, 2, 3, 4].map((j) => (
                    <g key={j}>
                        <line
                            x1={70}
                            x2={70 + plotWidth}
                            y1={y((ceiling * unit * j) / 4)}
                            y2={y((ceiling * unit * j) / 4)}
                            stroke="#5d455a"
                        />
                        <text x={60} y={y((ceiling * unit * j) / 4) + 5} textAnchor="end">
                            {(ceiling * j) / 4}
                        </text>
                    </g>
                ))}
                {periods.map(
                    (p, i) =>
                        (i === periods.length - 1 ||
                            (i % labelEvery === 0 && i <= periods.length - 1 - labelEvery)) && (
                            <text key={p} x={x(i)} y={266} textAnchor="middle">
                                {p}
                            </text>
                        ),
                )}
                {series.map((s, i) => {
                    const faded = focus ? focus !== label(s) : i >= 3;
                    return (
                        <g key={label(s)} opacity={faded ? 0.32 : 1}>
                            <path
                                fill="none"
                                stroke={colors[i % 10]}
                                strokeWidth={faded ? 1.5 : 3}
                                d={s[group]
                                    .map((v, j) =>
                                        v === null
                                            ? ""
                                            : (j > 0 && s[group][j - 1] !== null ? "L" : "M") +
                                              x(j) +
                                              " " +
                                              y(v),
                                    )
                                    .join(" ")}
                            />
                            {s[group].map(
                                (v, j) =>
                                    v !== null &&
                                    !faded && (
                                        <circle
                                            key={j}
                                            cx={x(j)}
                                            cy={y(v)}
                                            r={5}
                                            className="lab-trend-point"
                                            fill={colors[i % 10]}
                                            onClick={() =>
                                                onOpen({
                                                    artist: s.artist,
                                                    title: s.title,
                                                    start: periodStart(periods[j]),
                                                    end: periodEnd(periods[j]),
                                                })
                                            }
                                        >
                                            <title>
                                                {label(s)} · {periods[j]} · {valueLabel(v, metric)}
                                            </title>
                                        </circle>
                                    ),
                            )}
                        </g>
                    );
                })}
            </svg>
            <div className="lab-legend">
                {series.map((s, i) => (
                    <button
                        key={label(s)}
                        type="button"
                        aria-pressed={focus === label(s)}
                        onClick={() => setFocus(focus === label(s) ? null : label(s))}
                    >
                        <span style={{ color: colors[i % 10] }} aria-hidden="true">
                            ●{" "}
                        </span>
                        {label(s)}
                    </button>
                ))}
            </div>
            {onZoom && (
                <div className="lab-legend" aria-label="Zoom into a year">
                    {periods.map((p) => (
                        <button key={p} type="button" onClick={() => onZoom(p)}>
                            Explore {p} by month
                        </button>
                    ))}
                </div>
            )}
            <details>
                <summary>Chart values and play history</summary>
                <div className="lab-table">
                    <table>
                        <thead>
                            <tr>
                                <th scope="col">Period</th>
                                {series.map((s) => (
                                    <th scope="col" key={label(s)}>
                                        {label(s)}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {periods.map((p, j) => (
                                <tr key={p}>
                                    <th scope="row">{p}</th>
                                    {series.map((s) => {
                                        const v = s[group][j];
                                        return (
                                            <td key={label(s)} data-series={label(s)}>
                                                {v == null ? (
                                                    "—"
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            onOpen({
                                                                artist: s.artist,
                                                                title: s.title,
                                                                start: periodStart(p),
                                                                end: periodEnd(p),
                                                            })
                                                        }
                                                    >
                                                        {valueLabel(v, metric)}
                                                    </button>
                                                )}
                                            </td>
                                        );
                                    })}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </details>
        </section>
    );
}
