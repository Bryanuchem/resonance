import { useEffect, useRef } from "react";
import { BarChart, PieChart } from "echarts/charts";
import { AriaComponent, GridComponent, LegendComponent, TooltipComponent } from "echarts/components";
import { init, use, type EChartsCoreOption } from "echarts/core";
import { SVGRenderer } from "echarts/renderers";

import type { ArtistPerformance } from "../api/observatory";
import { displaySong, ObservatorySong, type SongCredits } from "./ObservatorySong";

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

const countAxis = {
    type: "value",
    splitNumber: 4,
    axisLabel: { hideOverlap: true, formatter: (value: number) => compact.format(value) },
};
const grid = { left: 55, top: 38, right: 20, bottom: 42 };

function rankingOptions(
    artists: ArtistPerformance[],
    field: "songs" | "albums",
    credits: SongCredits,
    sortByDaily = false,
): EChartsCoreOption {
    const tracks = artists.flatMap((row, index) => row[field].slice(0, 8).map((song) => {
        const display = field === "songs" ? displaySong(song, credits) : { title: song.title, artists: "" };
        return {
            ...song,
            count: sortByDaily ? song.daily : song.streams,
            selectedArtist: row.artist.name,
            itemStyle: { color: colors[index] },
            displayTitle: display.title,
            label: display.artists ? `${display.artists} - ${display.title}` : display.title,
        };
    })).filter(({ count }) => count !== null)
        .sort((left, right) => (right.count ?? 0) - (left.count ?? 0)).slice(0, 8);

    return {
        grid: { left: 135, top: 14, right: 25, bottom: 25 },
        xAxis: countAxis,
        tooltip: {
            renderMode: "richText",
            formatter: ({ dataIndex, value }: { dataIndex: number; value: number }) =>
                `${tracks[dataIndex].label}\nIncluded for ${tracks[dataIndex].selectedArtist}\n${exact.format(value)} ${sortByDaily ? "daily " : ""}streams`,
        },
        yAxis: {
            type: "category", inverse: true, data: tracks.map(({ displayTitle }) => displayTitle),
            axisLabel: { width: 115, overflow: "truncate" },
        },
        series: [{
            type: "bar",
            data: tracks.map(({ count, itemStyle }) => ({ value: count, itemStyle })),
        }],
    };
}

export function ObservatoryMetrics({ artists, chart, history = false }: {
    artists: ArtistPerformance[];
    chart: boolean;
    history?: boolean;
}) {
    if (!artists.length) return null;

    const daily = { label: "Daily streams at snapshot", value: (row: ArtistPerformance) => row.daily };
    const hasDaily = !chart && !history && artists.some((row) => row.daily != null);
    const solo = { label: "Solo streams", value: (row: ArtistPerformance) => row.solo_streams };
    const hasSolo = artists.some((row) => row.solo_streams != null);
    const rows = [
        { label: chart ? "Top 200 chart streams" : history ? "Period streams" : "Reported streams", value: (row: ArtistPerformance) => row.streams },
        { label: chart ? "Songs with chart counts" : "Songs in result", value: (row: ArtistPerformance) => row.observed_tracks },
        { label: chart ? "Lead chart streams" : "Lead streams", value: (row: ArtistPerformance) => row.streams == null ? null : row.lead_streams },
        ...(hasSolo ? [solo] : []),
        { label: chart ? "Featured chart streams" : "Featured streams", value: (row: ArtistPerformance) => row.streams == null ? null : row.feature_streams },
    ];
    const metrics = hasDaily ? [rows[0], daily, ...rows.slice(1)] : rows;
    const comparable = metrics.filter(({ value }) => artists.some((row) => value(row) != null));
    if (artists.length > 1) {
        if (!comparable.length) return null;
        return (
            <section aria-labelledby="artist-comparison-heading">
                <h2 id="artist-comparison-heading">Artist comparison</h2>
                <div className="observatory-comparison-grid">
                    {comparable.map(({ label, value }) => {
                        const values = artists.map(value);
                        const max = Math.max(1, ...values.map((count) => count ?? 0));
                        return (
                            <article className="observatory-panel" key={label}>
                                <h3>{label}</h3>
                                <ul className="observatory-comparison-bars" aria-label={label}>
                                    {artists.map(({ artist }, index) => (
                                        <li key={artist.id}>
                                            <div className="observatory-comparison-label">
                                                <span>{artist.name}</span>
                                                <strong>
                                                    {values[index] == null ? "Unavailable" : <MetricValue count={values[index]} />}
                                                </strong>
                                            </div>
                                            <div className="observatory-bar" aria-hidden="true">
                                                <span style={{
                                                    width: `${(values[index] ?? 0) / max * 100}%`,
                                                    backgroundColor: colors[index],
                                                }} />
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            </article>
                        );
                    })}
                </div>
                {hasSolo && <p className="observatory-coverage">Solo streams are included in lead streams.</p>}
            </section>
        );
    }

    return (
        <section className="observatory-kpis" aria-label="Key metrics">
            {comparable.map(({ label, value }) => (
                <article className="observatory-panel" key={label}>
                    <h2>{label}</h2>
                    <p className="observatory-single-metric">
                        <MetricValue count={value(artists[0])} />
                    </p>
                </article>
            ))}
            {hasSolo && <p className="observatory-coverage observatory-kpi-note">Solo streams are included in lead streams.</p>}
        </section>
    );
}

function MetricValue({ count }: { count: number | null | undefined }) {
    if (count == null) return <span>—</span>;
    const full = exact.format(count);
    return <span title={full} aria-label={full}>{count >= 1_000_000 ? compact.format(count) : full}</span>;
}

const percentage = new Intl.NumberFormat(undefined, {
    style: "percent",
    maximumFractionDigits: 1,
});

function CreditShare({ artists, chart }: { artists: ArtistPerformance[]; chart: boolean }) {
    return (
        <section className="observatory-panel observatory-credit-share">
            <h2>{chart ? "Lead vs featured chart streams" : "Lead vs featured streams"}</h2>
            <div className="observatory-credit-key" aria-hidden="true">
                <span>Lead</span>
                <span>Featured</span>
            </div>
            <div className="observatory-credit-grid">
                {artists.map(({ artist, lead_streams, feature_streams }) => {
                    const lead = lead_streams ?? 0;
                    const featured = feature_streams ?? 0;
                    const total = lead_streams == null || feature_streams == null ? 0 : lead + featured;
                    return (
                        <div key={artist.id} className="observatory-credit-artist">
                            {total > 0 ? <Visual title={artist.name} option={{
                                tooltip: {
                                    renderMode: "richText",
                                    formatter: ({ name, value, percent }: {
                                        name: string;
                                        value: number;
                                        percent: number;
                                    }) => `${name}\n${exact.format(value)} streams · ${percentage.format(percent / 100)}`,
                                },
                                series: [{
                                    type: "pie",
                                    radius: "72%",
                                    center: ["50%", "50%"],
                                    label: { show: false },
                                    data: [
                                        { name: "Lead", value: lead, itemStyle: { color: colors[0] } },
                                        { name: "Featured", value: featured, itemStyle: { color: colors[1] } },
                                    ],
                                }],
                            }} /> : (
                                <div className="observatory-credit-empty">
                                    <h3>{artist.name}</h3>
                                    <p>No credited stream observations.</p>
                                </div>
                            )}
                            {total > 0 && (
                                <p className="observatory-credit-percent">
                                    {percentage.format(lead / total)} lead · {percentage.format(featured / total)} featured
                                </p>
                            )}
                        </div>
                    );
                })}
            </div>
        </section>
    );
}

export function ObservatoryVisuals({
    artists, chart, credits, sortByDaily = false,
}: {
    artists: ArtistPerformance[];
    chart: boolean;
    credits: SongCredits;
    sortByDaily?: boolean;
}) {
    const years = [...new Set(artists.flatMap((artist) => artist.years?.map(({ year }) => year) ?? []))].sort();
    const metric = sortByDaily ? "daily" : "cumulative";

    return (
        <div className="observatory-visual-grid">
            {artists.some(({ lead_streams, feature_streams }) =>
                lead_streams != null && feature_streams != null && lead_streams + feature_streams > 0
            ) && <CreditShare artists={artists} chart={chart} />}
            {!chart && artists.length > 1 && (
                <ul className="observatory-artist-key" aria-label="Artist colors for stream charts">
                    {artists.map(({ artist }, index) => (
                        <li key={artist.id}>
                            <span aria-hidden="true" style={{ backgroundColor: colors[index] }} />
                            {artist.name}
                        </li>
                    ))}
                </ul>
            )}
            {chart && (
                <Visual title="Chart streams by calendar year" option={{
                    grid, legend: { top: 4 }, xAxis: { type: "category", data: years },
                    yAxis: countAxis,
                    series: artists.map((row) => ({
                        name: row.artist.name, type: "bar",
                        data: years.map((year) => row.years?.find((entry) => entry.year === year)?.streams ?? null),
                    })),
                }} />
            )}
            {artists.some(({ songs }) => songs.some((row) => !sortByDaily || row.daily != null)) && (
                <Visual title={chart ? "Highest-streamed chart tracks" : `Top songs by ${metric} streams`}
                    option={rankingOptions(artists, "songs", credits, sortByDaily)} />
            )}
            {!chart && artists.some(({ albums }) => albums.some((row) => !sortByDaily || row.daily != null)) && (
                <Visual title={`Top albums by ${metric} streams`}
                    option={rankingOptions(artists, "albums", credits, sortByDaily)} />
            )}
        </div>
    );
}

export function ObservatoryYearRankings({ artists, credits }: {
    artists: ArtistPerformance[];
    credits: SongCredits;
}) {
    if (!artists.some(({ years }) => years && years.length > 1)) return null;
    return (
        <section className="observatory-panel">
            <h2>Top songs by calendar year</h2>
            <p>Each column ranks published chart streams within the selected dates for that year.</p>
            {artists.map(({ artist, years }) => (
                <div key={artist.id} className="observatory-year-block">
                    <h3>{artist.name}</h3>
                    {!years?.length && <p>No chart observations in the selected period.</p>}
                    <div className="observatory-year-grid">
                        {years?.map(({ year, songs, streams }) => (
                            <div key={year}>
                                <h4>{year} · {exact.format(streams)} streams</h4>
                                <ol>
                                    {songs.slice(0, 5).map((song) => (
                                        <li key={song.id}>
                                            <ObservatorySong song={song} credits={credits} />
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
