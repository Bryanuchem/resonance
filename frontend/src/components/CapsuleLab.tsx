import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Entity, Entry, Metric, Summary, Target } from "../api/capsuleInsights";
import { label, valueLabel } from "../utils/capsuleInsights";
import { Trend } from "./CapsuleLabTrend";
import { capsuleUrl, type Listen } from "../api/timeCapsule";
import { useCapsuleData } from "../hooks/useCapsuleData";
import { formatListeningTime } from "../utils/capsuleDate";
import "./capsuleLab.css";

const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const n = (value: number) => value.toLocaleString();
const pct = (a: number, b: number) => (b ? ((100 * a) / b).toFixed(1) + "%" : "—");
function StatCards({ items }: { items: [string, string][] }) {
    return (
        <dl className="lab-stats">
            {items.map(([name, value]) => (
                <div className="capsule-card" key={name}>
                    <dt>{name}</dt>
                    <dd>{value}</dd>
                </div>
            ))}
        </dl>
    );
}

function Catalog({
    entries,
    metric,
    onOpen,
    limit = 20,
    shareOf,
}: {
    entries: Entry[];
    metric: Metric;
    onOpen: (target: Target) => void;
    limit?: number;
    shareOf?: number;
}) {
    const [count, setCount] = useState(limit);
    return (
        <>
            <ul className="lab-catalog">
                {entries.slice(0, count).map((e) => (
                    <li key={JSON.stringify([e.artist, e.title])}>
                        <button type="button" onClick={() => onOpen(e)}>
                            <strong>{e.title ?? e.artist}</strong>
                            {e.title && <small>{e.artist}</small>}
                        </button>
                        <span>
                            {valueLabel(metric === "time" ? e.played_ms : e.plays, metric)}
                            <small>
                                #{e.rank} {shareOf !== undefined ? "for this artist" : "in range"} · #
                                {metric === "time" ? e.all_time_rank_time : e.all_time_rank_plays} all
                                time
                            </small>
                            {shareOf !== undefined && (
                                <small>
                                    {pct(metric === "time" ? e.played_ms : e.plays, shareOf)} of artist{" "}
                                    {metric === "time" ? "time" : "plays"}
                                </small>
                            )}
                        </span>
                    </li>
                ))}
            </ul>
            {entries.length > count && (
                <button type="button" onClick={() => setCount(count + 20)}>
                    Show more
                </button>
            )}
        </>
    );
}

function Plays({
    target,
    query,
    revision,
}: {
    target: Target;
    query: Record<string, string>;
    revision: number;
}) {
    const [offset, setOffset] = useState(0);
    const result = useCapsuleData<{ listens: Listen[]; offset: number; total: number }>(
        capsuleUrl("/insights/plays", {
            ...query,
            artist: target.artist,
            title: target.title ?? "",
            start: target.start ?? query.start,
            end: target.end ?? query.end,
            weekday: target.weekday?.toString() ?? "",
            hour: target.hour?.toString() ?? "",
            offset: String(offset),
        }),
        revision,
    );
    const data = result?.data;
    return (
        <section className="capsule-card">
            <h3>Play history</h3>
            {(!data || !data.listens.length) && (
                <p role="status">
                    {result?.error ??
                        (data ? "No plays recorded for this selection." : "Loading plays…")}
                </p>
            )}
            {data && data.listens.length > 0 && (
                <>
                    <ul className="lab-catalog">
                        {data.listens.map((l, i) => (
                            <li key={l.ended_at + i}>
                                <div>
                                    <strong>{l.title}</strong>
                                    <small>
                                        {l.artist ?? "Unknown artist"}
                                        {l.album ? " · " + l.album : ""}
                                    </small>
                                </div>
                                <div>
                                    {formatListeningTime(l.played_ms)}
                                    {l.skipped ? " · Skipped" : ""}
                                    <small>{new Date(l.ended_at).toLocaleString()}</small>
                                </div>
                            </li>
                        ))}
                    </ul>
                    <nav className="lab-controls" aria-label="Listening Lab play pages">
                        <button
                            type="button"
                            disabled={!data.offset}
                            onClick={() => setOffset(Math.max(0, data.offset - 50))}
                        >
                            Previous
                        </button>
                        <span>
                            {data.offset + 1}–{data.offset + data.listens.length} of {n(data.total)}
                        </span>
                        <button
                            type="button"
                            disabled={data.offset + data.listens.length >= data.total}
                            onClick={() => setOffset(data.offset + data.listens.length)}
                        >
                            Next
                        </button>
                    </nav>
                </>
            )}
        </section>
    );
}

export function CapsuleLab({
    revision,
    demo,
    onDemo,
}: {
    revision: number;
    demo: boolean;
    onDemo: (demo: boolean) => void;
}) {
    const [metric, setMetric] = useState<Metric>("time");
    const [section, setSection] = useState("Overview");
    const [dates, setDates] = useState({ start: "", end: "", compare_start: "", compare_end: "" });
    const [group, setGroup] = useState<"years" | "months">("years");
    const [year, setYear] = useState("");
    const [search, setSearch] = useState("");
    const [target, setTarget] = useState<Target | null>(null);
    const drilldown = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (target) {
            drilldown.current?.focus({ preventScroll: true });
            drilldown.current?.scrollIntoView({ block: "start" });
        }
    }, [target]);
    const [compareSong, setCompareSong] = useState("");
    const [validation, setValidation] = useState("");
    const query = { ...dates, metric, demo: demo ? "true" : "" };
    const summary = useCapsuleData<Summary>(capsuleUrl("/insights", query), revision);
    const data = summary?.data;
    const effective = target
        ? {
              ...query,
              start: target.start ?? query.start,
              end: target.end ?? query.end,
              artist: target.artist,
              title: target.title ?? "",
          }
        : null;
    const entity = useCapsuleData<Entity>(
        target?.artist && effective ? capsuleUrl("/insights/entity", effective) : null,
        revision,
    );
    const compared = useCapsuleData<Entity>(
        effective && compareSong
            ? capsuleUrl("/insights/entity", { ...effective, title: compareSong })
            : null,
        revision,
    );
    const catalogue = useCapsuleData<Entity>(
        effective && target?.title ? capsuleUrl("/insights/entity", { ...effective, title: "" }) : null,
        revision,
    );
    function open(item: Target | null) {
        setTarget(item);
        setCompareSong("");
    }
    function selectSection(s: string) {
        setSection(s);
        setSearch("");
        open(null);
    }
    function previousPeriod() {
        if (!dates.start || !dates.end) return;
        const start = Date.parse(dates.start),
            end = Date.parse(dates.end),
            day = 86_400_000;
        const toDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);
        setDates({
            ...dates,
            compare_start: toDate(start - (end - start + day)),
            compare_end: toDate(start - day),
        });
        setValidation("");
    }
    function apply(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        const fields = new FormData(e.currentTarget);
        const next = {
            start: String(fields.get("start")),
            end: String(fields.get("end")),
            compare_start: String(fields.get("compare_start")),
            compare_end: String(fields.get("compare_end")),
        };
        if (
            (next.start && next.end && next.start > next.end) ||
            Boolean(next.compare_start) !== Boolean(next.compare_end) ||
            (next.compare_start && next.compare_start > next.compare_end)
        ) {
            setValidation("Use ordered dates and fill both comparison dates.");
            return;
        }
        setValidation("");
        setDates(next);
        setYear("");
        open(null);
    }
    const ids =
        data?.trend?.[group]
            .map((p, i) => ({ p, i }))
            .filter(({ p }) => group === "years" || !year || p.startsWith(year)) ?? [];
    const entries =
        (section === "Artists" ? data?.artists : data?.songs)?.filter((e) =>
            label(e).toLowerCase().includes(search.trim().toLowerCase()),
        ) ?? [];
    const detail = entity?.data;
    const heatMax = Math.max(1, ...(data?.heatmap.flat() ?? []));
    const detailMonths =
        data?.trend.months.filter(
            (m) =>
                (!effective?.start || m >= effective.start.slice(0, 7)) &&
                (!effective?.end || m <= effective.end.slice(0, 7)),
        ) ?? [];
    const observedMonths = new Set(data?.trend.observed_months ?? []);
    const detailSeries = detail
        ? [detail, ...(compared?.data ? [compared.data] : [])].map((d) => ({
              ...d.entry,
              years: [],
              months: detailMonths.map((month) => {
                  const row = d.months.find((m) => m.month === month);
                  return row
                      ? metric === "time"
                          ? row.played_ms
                          : row.plays
                      : observedMonths.has(month)
                        ? 0
                        : null;
              }),
          }))
        : [];
    return (
        <div className="capsule-lab">
            <div className="lab-hero">
                <p className="capsule-kicker">TIME CAPSULE / ANALYTICS</p>
                <h2>Listening Lab</h2>
                <p>Find the artists and songs behind your listening habits.</p>
                <button
                    type="button"
                    aria-pressed={demo}
                    onClick={() => {
                        onDemo(!demo);
                        setDates({ start: "", end: "", compare_start: "", compare_end: "" });
                        setYear("");
                        setGroup("years");
                        open(null);
                    }}
                >
                    {demo ? "Return to my history" : "Try fictional demo"}
                </button>
                {demo && (
                    <p role="status">Fictional demo. Your imported history is not shown or changed.</p>
                )}
            </div>
            <form
                className="capsule-card lab-filters"
                onSubmit={apply}
                key={JSON.stringify([dates, demo])}
            >
                <label>
                    From
                    <input type="date" name="start" defaultValue={dates.start} />
                </label>
                <label>
                    Through
                    <input type="date" name="end" defaultValue={dates.end} />
                </label>
                <label>
                    Compare from
                    <input type="date" name="compare_start" defaultValue={dates.compare_start} />
                </label>
                <label>
                    Compare through
                    <input type="date" name="compare_end" defaultValue={dates.compare_end} />
                </label>
                <button type="submit">Apply dates</button>
                {dates.start && dates.end && (
                    <button type="button" onClick={previousPeriod}>
                        Compare previous period
                    </button>
                )}
                <button
                    type="button"
                    onClick={() => {
                        setDates({ start: "", end: "", compare_start: "", compare_end: "" });
                        setYear("");
                        open(null);
                        setValidation("");
                    }}
                >
                    All time
                </button>
            </form>
            {validation && <p role="alert">{validation}</p>}
            <div className="lab-controls">
                <nav aria-label="Listening Lab views">
                    {["Overview", "Artists", "Songs"].map((s) => (
                        <button
                            type="button"
                            key={s}
                            aria-pressed={section === s}
                            onClick={() => selectSection(s)}
                        >
                            {s}
                        </button>
                    ))}
                </nav>
                <label>
                    Measure{" "}
                    <select value={metric} onChange={(e) => setMetric(e.target.value as Metric)}>
                        <option value="time">Listening time</option>
                        <option value="plays">Play count</option>
                    </select>
                </label>
            </div>
            {(!data || !data.stats.plays) && (
                <p role="status">
                    {summary?.error ??
                        (data
                            ? "No recorded listening in this range. Change the dates or try the fictional demo."
                            : "Loading listening analytics…")}
                </p>
            )}
            {data && data.stats.plays > 0 && (
                <>
                    <p className="lab-note">
                        Recorded history: {data.first_day} to {data.last_day}. If the selected range
                        begins or ends mid-period, those points are partial; gaps are not proof of
                        silence. Play count includes skips and partial plays.
                    </p>
                    {target && (
                        <div className="lab-detail" tabIndex={-1} ref={drilldown}>
                            <div className="lab-controls">
                                <h3>
                                    {target.title ??
                                        (target.artist ||
                                            (target.weekday !== undefined
                                                ? days[target.weekday] +
                                                  " · " +
                                                  String(target.hour).padStart(2, "0") +
                                                  ":00"
                                                : "Activity drill-down"))}
                                </h3>
                                <button type="button" onClick={() => open(null)}>
                                    Close detail
                                </button>
                            </div>
                            {target.title && (
                                <button type="button" onClick={() => open({ ...target, title: null })}>
                                    View artist: {target.artist}
                                </button>
                            )}
                            {(target.start || target.end) && (
                                <p>
                                    Period: {effective?.start} to {effective?.end}
                                </p>
                            )}
                            {target.artist &&
                                (!detail ? (
                                    <p role="status">{entity?.error ?? "Loading details…"}</p>
                                ) : (
                                    <>
                                        <StatCards
                                            items={[
                                                [
                                                    "Listening time",
                                                    formatListeningTime(detail.entry.played_ms),
                                                ],
                                                ["Plays", n(detail.entry.plays)],
                                                [
                                                    "Rank in this range",
                                                    detail.entry.rank === null
                                                        ? "Not ranked"
                                                        : "#" + detail.entry.rank,
                                                ],
                                                [
                                                    "All-time rank by time",
                                                    "#" + detail.entry.all_time_rank_time,
                                                ],
                                                [
                                                    "All-time rank by plays",
                                                    "#" + detail.entry.all_time_rank_plays,
                                                ],
                                                ["First seen in import", detail.first_seen ?? "—"],
                                                ["Last recorded play", detail.last_seen ?? "—"],
                                                [
                                                    "Active days / months",
                                                    detail.active_days + " / " + detail.active_months,
                                                ],
                                                [
                                                    "Peak day by plays",
                                                    detail.peak_day
                                                        ? detail.peak_day + " · " + detail.peak_day_plays
                                                        : "—",
                                                ],
                                                [
                                                    "Peak month by plays",
                                                    detail.peak_month
                                                        ? detail.peak_month +
                                                          " · " +
                                                          detail.peak_month_plays +
                                                          " (" +
                                                          pct(
                                                              detail.peak_month_plays,
                                                              detail.entry.plays,
                                                          ) +
                                                          ")"
                                                        : "—",
                                                ],
                                                [
                                                    "Longest return gap",
                                                    detail.largest_gap_days
                                                        ? detail.largest_gap_days +
                                                          " days" +
                                                          (detail.largest_gap_ended_on
                                                              ? " · back " + detail.largest_gap_ended_on
                                                              : "")
                                                        : "—",
                                                ],
                                                ...(target.title
                                                    ? ([
                                                          [
                                                              metric === "time"
                                                                  ? "Share of artist time"
                                                                  : "Share of artist plays",
                                                              detail.artist_share == null
                                                                  ? "—"
                                                                  : (100 * detail.artist_share).toFixed(
                                                                        1,
                                                                    ) + "%",
                                                          ],
                                                          [
                                                              "Rank for this artist",
                                                              detail.artist_rank
                                                                  ? "#" + detail.artist_rank
                                                                  : "—",
                                                          ],
                                                      ] as [string, string][])
                                                    : []),
                                            ]}
                                        />
                                        {!target.title && (
                                            <div className="lab-columns">
                                                <section className="capsule-card">
                                                    <h3>Songs by {target.artist}</h3>
                                                    <Catalog
                                                        entries={detail.songs}
                                                        metric={metric}
                                                        shareOf={
                                                            metric === "time"
                                                                ? detail.entry.played_ms
                                                                : detail.entry.plays
                                                        }
                                                        onOpen={(s) => open({ ...target, ...s })}
                                                    />
                                                </section>
                                                <section className="capsule-card">
                                                    <h3>Albums by {target.artist}</h3>
                                                    <ul className="lab-catalog">
                                                        {[...detail.albums]
                                                            .sort((a, b) =>
                                                                metric === "time"
                                                                    ? b.played_ms - a.played_ms
                                                                    : b.plays - a.plays,
                                                            )
                                                            .map((a) => (
                                                                <li key={a.title}>
                                                                    <span>{a.title}</span>
                                                                    <span>
                                                                        {valueLabel(
                                                                            metric === "time"
                                                                                ? a.played_ms
                                                                                : a.plays,
                                                                            metric,
                                                                        )}
                                                                    </span>
                                                                </li>
                                                            ))}
                                                    </ul>
                                                </section>
                                            </div>
                                        )}
                                        {target.title && (
                                            <label>
                                                Compare another song by this artist{" "}
                                                <select
                                                    value={compareSong}
                                                    onChange={(e) => setCompareSong(e.target.value)}
                                                >
                                                    <option value="">No comparison</option>
                                                    {catalogue?.data?.songs
                                                        .filter((s) => s.title !== target.title)
                                                        .map((s) => (
                                                            <option key={s.title} value={s.title ?? ""}>
                                                                {s.title}
                                                            </option>
                                                        ))}
                                                </select>
                                            </label>
                                        )}
                                        {compareSong && !compared?.data && (
                                            <p role="status">
                                                {compared?.error ?? "Loading song comparison…"}
                                            </p>
                                        )}
                                        <Trend
                                            heading={
                                                compareSong
                                                    ? "Compare songs by month"
                                                    : "Monthly listening"
                                            }
                                            metric={metric}
                                            group="months"
                                            periods={detailMonths}
                                            series={detailSeries}
                                            onOpen={(t) =>
                                                open({
                                                    ...t,
                                                    start:
                                                        t.start &&
                                                        effective?.start &&
                                                        effective.start > t.start
                                                            ? effective.start
                                                            : t.start,
                                                    end:
                                                        t.end && effective?.end && effective.end < t.end
                                                            ? effective.end
                                                            : t.end,
                                                })
                                            }
                                        />
                                    </>
                                ))}
                            <Plays
                                key={JSON.stringify([target, query])}
                                target={target}
                                query={query}
                                revision={revision}
                            />
                        </div>
                    )}
                    {section === "Overview" ? (
                        <>
                            <StatCards
                                items={[
                                    ["Listening time", formatListeningTime(data.stats.played_ms)],
                                    ["Play count", n(data.stats.plays)],
                                    ["Active days", n(data.stats.active_days)],
                                    ["Longest streak", data.stats.longest_streak + " days"],
                                    ["Peak listening day", data.stats.peak_day ?? "—"],
                                    [
                                        "Time per active day",
                                        formatListeningTime(
                                            data.stats.active_days
                                                ? data.stats.played_ms / data.stats.active_days
                                                : 0,
                                        ),
                                    ],
                                    ["Skipped when known", pct(data.stats.skips, data.stats.known_skip)],
                                    ["Skip flag coverage", pct(data.stats.known_skip, data.stats.plays)],
                                    [
                                        "Time with top five artists",
                                        pct(data.stats.top_five_ms, data.stats.played_ms),
                                    ],
                                    [
                                        "Time on first-recorded song days",
                                        formatListeningTime(data.stats.first_seen_ms),
                                    ],
                                    [
                                        "Time on returning song days",
                                        formatListeningTime(data.stats.repeat_ms),
                                    ],
                                ]}
                            />
                            <section className="capsule-card">
                                <h3>When do you listen?</h3>
                                <p>
                                    Recorded listening time grouped by local weekday and stream-end hour.
                                    Select a cell to see its plays.
                                </p>
                                <div className="lab-table">
                                    <table className="lab-heat">
                                        <thead>
                                            <tr>
                                                <th scope="col">Hour</th>
                                                {data.heatmap[0]?.map((_, i) => (
                                                    <th scope="col" key={i}>
                                                        {String(i).padStart(2, "0")}
                                                    </th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {data.heatmap.map((row, day) => (
                                                <tr key={day}>
                                                    <th scope="row">{days[day]}</th>
                                                    {row.map((ms, hour) => (
                                                        <td key={hour}>
                                                            <button
                                                                type="button"
                                                                title={formatListeningTime(ms)}
                                                                aria-label={
                                                                    days[day] +
                                                                    " " +
                                                                    hour +
                                                                    ":00, " +
                                                                    formatListeningTime(ms)
                                                                }
                                                                style={{
                                                                    background:
                                                                        "rgba(255,180,145," +
                                                                        (0.08 + (0.84 * ms) / heatMax) +
                                                                        ")",
                                                                }}
                                                                onClick={() =>
                                                                    open({
                                                                        artist: "",
                                                                        weekday: day,
                                                                        hour,
                                                                    })
                                                                }
                                                            />
                                                        </td>
                                                    ))}
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                <div className="lab-scale" aria-label="Heatmap scale">
                                    <small>0 min</small>
                                    <div aria-hidden="true" />
                                    <small>{formatListeningTime(heatMax)}</small>
                                </div>
                            </section>
                            {data.comparison && (
                                <section className="capsule-card">
                                    <h3>Period comparison</h3>
                                    <p>
                                        {data.range_start} to {data.range_end} versus{" "}
                                        {dates.compare_start} to {dates.compare_end}. Compare equally
                                        sized periods for like-for-like totals.
                                    </p>
                                    <StatCards
                                        items={[
                                            [
                                                "Comparison listening time",
                                                formatListeningTime(data.comparison.stats.played_ms),
                                            ],
                                            ["Comparison plays", n(data.comparison.stats.plays)],
                                        ]}
                                    />
                                    <ul className="lab-catalog">
                                        {data.comparison.movers.map((m) => (
                                            <li key={m.artist}>
                                                <button
                                                    type="button"
                                                    onClick={() => open({ artist: m.artist })}
                                                >
                                                    {m.artist}
                                                </button>
                                                <span>
                                                    {m.played_ms_change >= 0 ? "+" : "−"}
                                                    {formatListeningTime(
                                                        Math.abs(m.played_ms_change),
                                                    )} · {m.plays_change >= 0 ? "+" : ""}
                                                    {m.plays_change} plays
                                                    <small>
                                                        {m.status === "entered"
                                                            ? "Entered the rankings"
                                                            : m.status === "left"
                                                              ? "Left the rankings"
                                                              : m.rank_change == null
                                                                ? "No rank change available"
                                                                : (m.rank_change >= 0 ? "+" : "") +
                                                                  m.rank_change +
                                                                  " rank positions"}
                                                    </small>
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                </section>
                            )}
                        </>
                    ) : (
                        <section className="capsule-card">
                            <h3>{section} in this range</h3>
                            <label>
                                Search {section.toLowerCase()}{" "}
                                <input
                                    type="search"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                />
                            </label>
                            {entries.length ? (
                                <Catalog entries={entries} metric={metric} onOpen={open} />
                            ) : (
                                <p>No matches found.</p>
                            )}
                        </section>
                    )}
                    {section === "Artists" && !search && data.artist_discoveries && (
                        <div className="lab-columns">
                            <section className="capsule-card">
                                <h3>First recorded listens</h3>
                                <p>First seen in your import, not necessarily your first listen ever.</p>
                                {data.artist_discoveries.first_seen.length ? (
                                    <ul className="lab-catalog">
                                        {data.artist_discoveries.first_seen.map((e) => (
                                            <li key={e.artist}>
                                                <button type="button" onClick={() => open(e)}>
                                                    {e.artist}
                                                </button>
                                                <time dateTime={e.day}>{e.day}</time>
                                            </li>
                                        ))}
                                    </ul>
                                ) : (
                                    <p>No first listens in this range.</p>
                                )}
                            </section>
                            <section className="capsule-card">
                                <h3>Artists you rediscovered</h3>
                                <p>Played again after at least 90 days without a recorded play.</p>
                                {data.artist_discoveries.rediscovered.length ? (
                                    <ul className="lab-catalog">
                                        {data.artist_discoveries.rediscovered.map((e) => (
                                            <li key={e.artist}>
                                                <button type="button" onClick={() => open(e)}>
                                                    {e.artist}
                                                </button>
                                                <span>
                                                    <time dateTime={e.day}>{e.day}</time>
                                                    <small>{e.days_since_previous} days away</small>
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                ) : (
                                    <p>No recorded returns in this range.</p>
                                )}
                            </section>
                        </div>
                    )}
                    {section === "Songs" && !search && (
                        <div className="lab-columns">
                            {(
                                [
                                    [
                                        "On repeat",
                                        "on_repeat",
                                        "At least three plays on one recorded day.",
                                    ],
                                    [
                                        "Rediscovered",
                                        "rediscovered",
                                        "A recorded return after at least 90 days.",
                                    ],
                                    [
                                        "Long-time favourites",
                                        "long_time",
                                        "Heard in at least four distinct months.",
                                    ],
                                ] as const
                            ).map(([heading, key, rule]) => (
                                <section className="capsule-card" key={key}>
                                    <h3>{heading}</h3>
                                    <p>{rule}</p>
                                    {data.shelves[key].length ? (
                                        <Catalog
                                            entries={data.shelves[key]}
                                            metric={metric}
                                            onOpen={open}
                                            limit={5}
                                        />
                                    ) : (
                                        <p>No qualifying songs in this range.</p>
                                    )}
                                </section>
                            ))}
                        </div>
                    )}
                    <section className="lab-controls" aria-label="Trend granularity">
                        <button
                            aria-pressed={group === "years"}
                            type="button"
                            onClick={() => {
                                setGroup("years");
                                setYear("");
                            }}
                        >
                            Year
                        </button>
                        <button
                            aria-pressed={group === "months"}
                            type="button"
                            onClick={() => {
                                setGroup("months");
                                setYear("");
                            }}
                        >
                            Month
                        </button>
                        {year && <span>Zoomed to {year}</span>}
                    </section>
                    {(section === "Songs"
                        ? ["songs"]
                        : section === "Artists"
                          ? ["artists"]
                          : ["artists", "songs"]
                    ).map((kind) => {
                        const key = kind as "artists" | "songs";
                        return (
                            <Trend
                                key={key}
                                heading={"Top 10 " + key}
                                metric={metric}
                                group={group}
                                periods={ids.map(({ p }) => p)}
                                series={data.trend[key].map((s) => ({
                                    ...s,
                                    [group]: ids.map(({ i }) => s[group][i]),
                                }))}
                                onOpen={(t) =>
                                    open({
                                        ...t,
                                        start:
                                            t.start && dates.start && dates.start > t.start
                                                ? dates.start
                                                : t.start,
                                        end: t.end && dates.end && dates.end < t.end ? dates.end : t.end,
                                    })
                                }
                                onZoom={
                                    group === "years"
                                        ? (p) => {
                                              setYear(p);
                                              setGroup("months");
                                          }
                                        : undefined
                                }
                            />
                        );
                    })}
                </>
            )}
        </div>
    );
}
