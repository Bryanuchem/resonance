"""Local-only, filterable listening analytics. Demo rows never touch the database."""
from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone

from app.database.time_capsule import history_database

UNKNOWN_ARTIST = "Unknown artist"
UNKNOWN_ALBUM = "Unknown album"
PAGE_SIZE = 50
DAY = timedelta(days=1)
# Stable catalogue shared by all demo charts, lists and drill-downs.
DEMO_ARTISTS = (
    "Morrowfield", "Hollow Coast", "Nova South", "Copper Lake", "The Lantern Hours",
    "Ivory District", "Soft Relay", "Daybreak Club", "Field Notes", "Sunroom Choir",
    "Violet Gables", "The Quiet Hours",
)
DEMO_SONGS = (
    "Night Ferry", "Blue Light", "Paper Moons", "Open Water", "Late Checkout", "Copperline",
    "Sunday Signal", "Northbound", "Low Tide", "First Light", "Glass Radio", "Harbour Lights",
)


def demo_rows():
    rows = []
    for year in range(2022, 2027):
        for month in range(1, 13):
            for i, artist in enumerate(DEMO_ARTISTS):
                if (year + month + i) % 7 == 0:
                    continue
                count = 2 + (year + month + i) % 5 + (7 if (year - 2022) % 4 == i else 0)
                if i == 0 and year == 2025 and month in (3, 4, 5):
                    count += 16
                for j in range(count):
                    title = DEMO_SONGS[i] if j % 5 < 3 else DEMO_SONGS[i] + (" (Live)" if j % 2 else " II")
                    stamp = datetime(year, month, 19 if j == 0 else 1 + (j * 3 + i) % 27,
                                     17 + (j + i) % 6, (j * 7) % 60, tzinfo=timezone.utc)
                    skipped = None if j == 0 else (j + i) % 8 == 0
                    duration = 7_000 + 150 * j if skipped else 216_000 - ((i * 17 + j * 5) % 99) * 1_000
                    rows.append((stamp.isoformat(), title, artist, f"Volume {1 + int(j % 5 >= 3)}", duration, skipped))
    return tuple(sorted(rows, reverse=True))


DEMO_ROWS = demo_rows()


@dataclass(frozen=True, slots=True)
class Play:
    stamp: str
    day: date
    hour: int
    title: str
    artist: str | None
    album: str | None
    duration: int
    skipped: bool | None

    @property
    def who(self):
        return self.artist or UNKNOWN_ARTIST

    def listen(self):
        return {
            "ended_at": self.stamp, "title": self.title, "artist": self.artist,
            "album": self.album, "played_ms": self.duration, "skipped": self.skipped,
        }


@dataclass(slots=True)
class Total:
    played_ms: int = 0
    plays: int = 0

    def add(self, play):
        self.played_ms += play.duration
        self.plays += 1

    def value(self, metric):
        return self.plays if metric == "plays" else self.played_ms


def load_plays(database, zone, demo):
    def collect(rows):
        result = []
        for stamp, title, artist, album, duration, skipped in rows:
            local = datetime.fromisoformat(stamp).astimezone(zone)
            result.append(Play(stamp, local.date(), local.hour, title, artist, album, duration,
                               bool(skipped) if skipped is not None else None))
        return result

    if demo:
        return collect(DEMO_ROWS)
    with history_database(database) as connection:
        return collect(connection.execute("""
            SELECT ended_at, title, artist, album, played_ms, skipped
            FROM history_listens ORDER BY ended_at DESC, id
        """))


def in_range(day, start, end):
    return (start is None or day >= start) and (end is None or day <= end)


def order(totals, metric):
    other = "time" if metric == "plays" else "plays"
    return sorted(totals, key=lambda k: (
        -totals[k].value(metric), -totals[k].value(other), k[0].casefold(),
        (k[1] or "").casefold(), k[0], k[1] or "",
    ))


def rank_map(totals, metric):
    return {k: i for i, k in enumerate(order(totals, metric), 1)}


def month(day):
    return day.isoformat()[:7]


class Slice:
    def __init__(self):
        self.artists = defaultdict(Total)
        self.songs = defaultdict(Total)
        self.by_day = defaultdict(Total)
        self.by_month = defaultdict(Total)
        self.heatmap = [[0] * 24 for _ in range(7)]
        self.total = Total()
        self.skips = self.known_skip = self.first_seen_ms = 0

    def add(self, play, is_first_day):
        self.artists[play.who, None].add(play)
        self.songs[play.who, play.title].add(play)
        self.by_day[play.day].add(play)
        self.by_month[month(play.day)].add(play)
        self.heatmap[play.day.weekday()][play.hour] += play.duration
        self.total.add(play)
        if play.skipped is not None:
            self.known_skip += 1
            self.skips += int(play.skipped)
        if is_first_day:
            self.first_seen_ms += play.duration

    def stats(self):
        streak = longest = 0
        prev = None
        for day in sorted(self.by_day):
            streak = streak + 1 if prev is not None and day - prev == DAY else 1
            longest = max(longest, streak)
            prev = day
        peak = max(self.by_day, key=lambda day: (self.by_day[day].played_ms, day), default=None)
        top = sorted((t.played_ms for t in self.artists.values()), reverse=True)[:5]
        return {
            "plays": self.total.plays, "played_ms": self.total.played_ms,
            "active_days": len(self.by_day), "longest_streak": longest, "peak_day": peak,
            "skips": self.skips, "known_skip": self.known_skip, "first_seen_ms": self.first_seen_ms,
            "repeat_ms": self.total.played_ms - self.first_seen_ms, "top_five_ms": sum(top),
        }


class Ranks:
    def __init__(self, totals):
        self.time = rank_map(totals, "time")
        self.plays = rank_map(totals, "plays")

    def entry(self, key, total, rank):
        return {
            "artist": key[0], "title": key[1], "plays": total.plays, "played_ms": total.played_ms,
            "rank": rank, "all_time_rank_time": self.time[key], "all_time_rank_plays": self.plays[key],
        }

    def entries(self, totals, metric):
        return [self.entry(k, totals[k], i) for i, k in enumerate(order(totals, metric), 1)]


def all_totals(plays):
    artists = defaultdict(Total)
    songs = defaultdict(Total)
    first = {}
    for p in plays:  # newest first; last assignment is the earliest recorded day
        artists[p.who, None].add(p)
        songs[p.who, p.title].add(p)
        first[p.who, p.title] = p.day
    return artists, songs, first


def calendar_months(start, end):
    if start is None or end is None or start > end:
        return []
    return [f"{index // 12:04}-{index % 12 + 1:02}"
            for index in range(start.year * 12 + start.month - 1, end.year * 12 + end.month)]


def trends(filtered, artist_entries, song_entries, months, metric):
    artist_keys = [(item["artist"], None) for item in artist_entries[:10]]
    song_keys = [(item["artist"], item["title"]) for item in song_entries[:10]]
    keys = set(artist_keys + song_keys)
    seen = set()
    years = sorted({m[:4] for m in months})
    by_month = defaultdict(Counter)
    by_year = defaultdict(Counter)
    for p in filtered:
        m = month(p.day)
        seen.add(m)
        increment = 1 if metric == "plays" else p.duration
        for key in ((p.who, None), (p.who, p.title)):
            if key in keys:
                by_month[key][m] += increment
                by_year[key][m[:4]] += increment
    seen_years = {m[:4] for m in seen}

    def series(selected):
        return [{
            "artist": key[0], "title": key[1],
            "years": [by_year[key][y] if y in seen_years else None for y in years],
            "months": [by_month[key][m] if m in seen else None for m in months],
        } for key in selected]
    return {
        "years": years, "months": months, "artists": series(artist_keys), "songs": series(song_keys),
        "observed_months": sorted(seen),
    }


def gap_days(days):
    ordered = sorted(days)
    return max(((b - a).days for a, b in zip(ordered, ordered[1:])), default=0)


def song_shelves(filtered, entries):
    days = defaultdict(Counter)
    months = defaultdict(set)
    for p in filtered:
        key = p.who, p.title
        days[key][p.day] += 1
        months[key].add(month(p.day))
    names = [(entry["artist"], entry["title"]) for entry in entries]
    by_key = dict(zip(names, entries))
    peaks = {key: max(days[key].values()) for key in names}
    gaps = {key: gap_days(days[key]) for key in names}
    return {
        "on_repeat": [by_key[k] for k in sorted(names, key=lambda k: -peaks[k]) if peaks[k] >= 3][:10],
        "rediscovered": [by_key[k] for k in sorted(names, key=lambda k: -gaps[k]) if gaps[k] >= 90][:10],
        "long_time": [by_key[k] for k in sorted(names, key=lambda k: -len(months[k])) if len(months[k]) >= 4][:10],
    }


def artist_discoveries(plays, entries, start, end):
    by_artist = defaultdict(set)
    for p in plays:
        by_artist[p.who].add(p.day)
    first, returned = [], []
    for entry in entries:
        days = sorted(by_artist[entry["artist"]])
        if in_range(days[0], start, end):
            first.append({**entry, "day": days[0]})
        # Use the strongest recorded comeback in the window, including the play
        # before the start of that window if the import contains it.
        gaps = [(b - a, b) for a, b in zip(days, days[1:]) if in_range(b, start, end)]
        if gaps:
            gap, day = max(gaps)
            if gap.days >= 90:
                returned.append({**entry, "day": day, "days_since_previous": gap.days})
    first.sort(key=lambda item: item["day"], reverse=True)
    returned.sort(key=lambda item: (item["days_since_previous"], item["day"]), reverse=True)
    return {"first_seen": first[:10], "rediscovered": returned[:10]}


def compare_slices(current, previous, metric):
    ranks = rank_map(current.artists, metric)
    old = rank_map(previous.artists, metric)
    movers = []
    for key in ranks.keys() | old.keys():
        a, b = current.artists.get(key, Total()), previous.artists.get(key, Total())
        movers.append({
            "artist": key[0],
            "plays_change": a.plays - b.plays,
            "played_ms_change": a.played_ms - b.played_ms,
            "rank_change": old[key] - ranks[key] if key in ranks and key in old else None,
            "status": "entered" if key not in old else "left" if key not in ranks else "ranked",
        })
    value = "plays_change" if metric == "plays" else "played_ms_change"
    movers.sort(key=lambda m: (-abs(m[value]), m["artist"].casefold(), m["artist"]))
    return {"stats": previous.stats(), "movers": movers[:12]}


def insights(plays, start, end, metric, compare_start=None, compare_end=None):
    artist_totals, song_totals, first = all_totals(plays)
    current, previous = Slice(), Slice()
    selected = []
    for p in plays:
        initial = p.day == first[p.who, p.title]
        if in_range(p.day, start, end):
            current.add(p, initial)
            selected.append(p)
        if compare_start and compare_end and in_range(p.day, compare_start, compare_end):
            previous.add(p, initial)
    first_day = min((p.day for p in plays), default=None)
    last_day = max((p.day for p in plays), default=None)
    range_start, range_end = start or first_day, end or last_day
    artists = Ranks(artist_totals).entries(current.artists, metric)
    songs = Ranks(song_totals).entries(current.songs, metric)
    return {
        "first_day": first_day, "last_day": last_day, "range_start": range_start, "range_end": range_end,
        "stats": current.stats(), "heatmap": current.heatmap, "artists": artists, "songs": songs,
        "shelves": song_shelves(selected, songs),
        "artist_discoveries": artist_discoveries(plays, artists, start, end),
        "trend": trends(selected, artists, songs, calendar_months(range_start, range_end), metric),
        "comparison": compare_slices(current, previous, metric) if compare_start and compare_end else None,
    }


def entity(plays, start, end, metric, artist, title):
    artist_totals, song_totals, _ = all_totals(plays)
    key = artist, title
    global_totals = song_totals if title is not None else artist_totals
    if key not in global_totals:
        return None
    artist_slice, selection = Slice(), Slice()
    albums = defaultdict(Total)
    first_seen = last_seen = None
    for p in plays:
        if p.who != artist:
            continue
        if in_range(p.day, start, end):
            artist_slice.add(p, False)
        if title is not None and title != p.title:
            continue
        first_seen = p.day if first_seen is None else min(first_seen, p.day)
        last_seen = p.day if last_seen is None else max(last_seen, p.day)
        if in_range(p.day, start, end):
            selection.add(p, False)
            albums[p.album or UNKNOWN_ALBUM, None].add(p)
    all_filtered = defaultdict(Total)
    for p in plays:
        if in_range(p.day, start, end):
            all_filtered[p.who, p.title if title is not None else None].add(p)
    rank = rank_map(all_filtered, metric).get(key)
    artist_rank = rank_map(artist_slice.songs, metric).get(key) if title is not None else None
    peak_day = max(selection.by_day, key=lambda day: (selection.by_day[day].plays, day), default=None)
    peak_month = max(selection.by_month, key=lambda m: (selection.by_month[m].plays, m), default=None)
    peak_month_plays = selection.by_month[peak_month].plays if peak_month else 0
    recorded_days = sorted(selection.by_day)
    largest_gap, gap_ended = max(
        (((b - a).days, b) for a, b in zip(recorded_days, recorded_days[1:])),
        default=(0, None),
    )
    return {
        "entry": Ranks(global_totals).entry(key, selection.total, rank),
        "first_seen": first_seen, "last_seen": last_seen,
        "active_days": len(selection.by_day), "active_months": len(selection.by_month),
        "peak_day": peak_day, "peak_day_plays": selection.by_day[peak_day].plays if peak_day else 0,
        "peak_month": peak_month, "peak_month_plays": peak_month_plays,
        "peak_month_share": peak_month_plays / selection.total.plays if selection.total.plays else None,
        "largest_gap_days": largest_gap, "largest_gap_ended_on": gap_ended,
        "artist_share": (selection.total.value(metric) / artist_slice.total.value(metric)
                         if title is not None and artist_slice.total.value(metric) else None),
        "artist_rank": artist_rank,
        "songs": Ranks(song_totals).entries(artist_slice.songs, metric) if title is None else [],
        "albums": [{"title": k[0], "plays": albums[k].plays, "played_ms": albums[k].played_ms}
                   for k in order(albums, metric)],
        "months": [{"month": m, "plays": selection.by_month[m].plays, "played_ms": selection.by_month[m].played_ms}
                   for m in sorted(selection.by_month)],
    }


def page_plays(database, zone, demo, start, end, artist, title, weekday, hour, offset):
    if demo or weekday is not None or hour is not None:
        rows = (p for p in load_plays(database, zone, demo) if in_range(p.day, start, end)
                and (artist is None or artist == p.who) and (title is None or title == p.title)
                and (weekday is None or weekday == p.day.weekday()) and (hour is None or hour == p.hour))
        page, total = [], 0
        for p in rows:
            if offset <= total < offset + PAGE_SIZE:
                page.append(p.listen())
            total += 1
        return {"listens": page, "total": total, "offset": offset}

    conditions, values = [], []
    if start:
        conditions.append("ended_at >= ?")
        values.append(datetime.combine(start, datetime.min.time(), zone).astimezone(timezone.utc).isoformat())
    if end and end < date.max:
        conditions.append("ended_at < ?")
        values.append(datetime.combine(end + DAY, datetime.min.time(), zone).astimezone(timezone.utc).isoformat())
    if artist is not None:
        conditions.append("COALESCE(artist, ?) = ?")
        values.extend((UNKNOWN_ARTIST, artist))
    if title is not None:
        conditions.append("title = ?")
        values.append(title)
    where = " WHERE " + " AND ".join(conditions) if conditions else ""
    with history_database(database) as connection:
        connection.execute("BEGIN")
        total = connection.execute("SELECT COUNT(*) FROM history_listens" + where, values).fetchone()[0]
        rows = connection.execute(
            "SELECT ended_at, title, artist, album, played_ms, skipped FROM history_listens"
            + where + " ORDER BY ended_at DESC, id LIMIT ? OFFSET ?", [*values, PAGE_SIZE, offset],
        )
        page = [
            {**dict(row), "skipped": bool(row["skipped"]) if row["skipped"] is not None else None}
            for row in rows
        ]
    return {"listens": page, "total": total, "offset": offset}
