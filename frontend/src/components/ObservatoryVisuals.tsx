import { useEffect, useRef } from "react";
import { BarChart, PieChart } from "echarts/charts";
import { AriaComponent, GridComponent, LegendComponent, TooltipComponent } from "echarts/components";
import { init, use, type EChartsCoreOption } from "echarts/core";
import { SVGRenderer } from "echarts/renderers";

import type { ArtistPerformance } from "../api/observatory";

use([BarChart, PieChart, AriaComponent, GridComponent, LegendComponent, TooltipComponent, SVGRenderer]);

const compact = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });
const exact = new Intl.NumberFormat();
const colors = ["#006f70", "#245dc1", "#a34619", "#6948a1", "#9a3d65", "#446522"];

function Visual({ title, option }: { title: string; option: EChartsCoreOption }) {
    const surface = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!surface.current) return;
        const chart = init(surface.current, undefined, { renderer: "svg" });
        chart.setOption({
            animation: false,
            color: colors,
            tooltip: { renderMode: "richText", valueFormatter: (value: number) => exact.format(value) },
            aria: { enabled: true },
            ...option,
        });
        const resize = new ResizeObserver(() => chart.resize());
        resize.observe(surface.current);
        return () => {
            resize.disconnect();
            chart.dispose();
        };
    }, [option]);

    return (
        <section className="observatory-panel observatory-visual">
            <h2>{title}</h2>
            <div className="observatory-small-chart" ref={surface} />
        </section>
    );
}

const countAxis = { type: "value", axisLabel: { formatter: (value: number) => compact.format(value) } };
const grid = { left: 55, top: 38, right: 20, bottom: 42 };

function rankingOptions(artists: ArtistPerformance[], field: "songs" | "albums"): EChartsCoreOption {
    const tracks = artists.flatMap((row) => row[field].slice(0, 5).map((song) => ({
        ...song,
        label: artists.length > 1 ? `${row.artist.name} · ${song.title}` : song.title,
    }))).sort((left, right) => right.streams - left.streams).slice(0, 8);

    return {
        grid: { left: 135, top: 14, right: 25, bottom: 25 },
        xAxis: countAxis,
        yAxis: {
            type: "category", inverse: true, data: tracks.map(({ label }) => label),
            axisLabel: { width: 115, overflow: "truncate" },
        },
        series: [{ type: "bar", data: tracks.map(({ streams }) => streams) }],
    };
}

export function ObservatoryMetrics({ artists, chart }: {
    artists: ArtistPerformance[];
    chart: boolean;
}) {
    const rows = [
        { label: chart ? "Observed chart streams" : "Reported streams", value: (row: ArtistPerformance) => row.streams },
        { label: chart ? "Songs with observations" : "Songs in result", value: (row: ArtistPerformance) => row.observed_tracks },
        { label: "Lead streams", value: (row: ArtistPerformance) => row.lead_streams },
        { label: "Featured streams", value: (row: ArtistPerformance) => row.feature_streams },
    ];
    return (
        <section className="observatory-kpis" aria-label="Key metrics">
            {rows.map(({ label, value }) => (
                <article className="observatory-panel" key={label}>
                    <h2>{label}</h2>
                    <dl>
                        {artists.map((artist) => {
                            const count = value(artist);
                            const fullCount = count == null ? undefined : exact.format(count);
                            return (
                                <div key={artist.artist.id}>
                                    <dt>{artist.artist.name}</dt>
                                    <dd title={fullCount} aria-label={fullCount}>
                                        {count == null ? "—" : count >= 1_000_000 ? compact.format(count) : fullCount}
                                    </dd>
                                </div>
                            );
                        })}
                    </dl>
                </article>
            ))}
        </section>
    );
}

export function ObservatoryVisuals({
    artists, chart,
}: {
    artists: ArtistPerformance[];
    chart: boolean;
}) {
    const names = artists.map(({ artist }) => artist.name);
    const years = [...new Set(artists.flatMap((artist) => artist.years?.map(({ year }) => year) ?? []))].sort();
    const indexed = artists.reduce((count, row) => count + (row.chart_indexed ?? 0), 0);
    const total = artists.reduce((count, row) => count + (row.chart_tracks ?? 0), 0);

    return (
        <div className="observatory-visual-grid">
            <Visual title="Lead vs featured streams" option={{
                grid, legend: { top: 4 }, xAxis: { type: "category", data: names },
                yAxis: countAxis,
                series: [
                    { name: "Lead", type: "bar", stack: "credit", data: artists.map((row) => row.lead_streams ?? null) },
                    { name: "Featured", type: "bar", stack: "credit", data: artists.map((row) => row.feature_streams ?? null) },
                ],
            }} />
            {chart ? (
                <Visual title="Streams by calendar year" option={{
                    grid, legend: { top: 4 }, xAxis: { type: "category", data: years },
                    yAxis: countAxis,
                    series: artists.map((row) => ({
                        name: row.artist.name, type: "bar",
                        data: years.map((year) => row.years?.find((entry) => entry.year === year)?.streams ?? null),
                    })),
                }} />
            ) : (
                <Visual title="Daily streams at snapshot" option={{
                    grid, xAxis: { type: "category", data: names }, yAxis: countAxis,
                    series: [{ type: "bar", data: artists.map((row) => row.daily) }],
                }} />
            )}
            <Visual title={chart ? "Highest-streamed chart tracks" : "Top songs by cumulative streams"}
                option={rankingOptions(artists, "songs")} />
            {chart ? (
                <Visual title="Chart index coverage" option={{
                    legend: { bottom: 0 },
                    series: [{
                        type: "pie", radius: ["45%", "70%"], center: ["50%", "46%"],
                        data: [{ name: "Indexed", value: indexed }, { name: "Unavailable", value: total - indexed }],
                    }],
                }} />
            ) : <Visual title="Top albums by cumulative streams" option={rankingOptions(artists, "albums")} />}
        </div>
    );
}

export function ObservatoryYearRankings({ artists }: { artists: ArtistPerformance[] }) {
    if (!artists.some(({ years }) => years && years.length > 1)) return null;
    return (
        <section className="observatory-panel">
            <h2>Top songs by calendar year</h2>
            <p>Each column ranks streams observed within the selected dates for that year.</p>
            {artists.map(({ artist, years }) => (
                <div key={artist.id} className="observatory-year-block">
                    <h3>{artist.name}</h3>
                    <div className="observatory-year-grid">
                        {years?.map(({ year, songs, streams }) => (
                            <div key={year}>
                                <h4>{year} · {exact.format(streams)} streams</h4>
                                <ol>
                                    {songs.slice(0, 5).map((song) => (
                                        <li key={song.id}>
                                            <span>{song.title.replace(/^\*\s*/, "")}</span>
                                            <small>{song.credit === "feature" ? "Featured" : "Lead"}</small>
                                            <strong>{exact.format(song.streams)}</strong>
                                        </li>
                                    ))}
                                </ol>
                            </div>
                        ))}
                    </div>
                </div>
            ))}
        </section>
    );
}
