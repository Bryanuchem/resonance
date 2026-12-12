from collections import defaultdict
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from app.database.time_capsule import history_database, history_state
from app.schema.time_capsule import (
    DayMemory, HistoryOverview, HistoryPage, HistoryTotal, ImportReport, Listen,
    ListeningPeriod, MusicTotal,
)

PAGE_SIZE = 50


def day_memory(day, items):
    tracks = defaultdict(list)
    for listen in items:
        tracks[listen.title, listen.artist].append(listen)

    most_played = max(
        tracks.values(),
        key=lambda listens: (len(listens), sum(listen.played_ms for listen in listens)),
    )
    return DayMemory(
        day=day,
        streams=len(items),
        played_ms=sum(listen.played_ms for listen in items),
        highlight=most_played[0],
        highlight_plays=len(most_played),
        highlight_played_ms=sum(listen.played_ms for listen in most_played),
    )


def read_overview(database, selected: date, zone: ZoneInfo):
    days = set()
    matches = defaultdict(list)
    with history_database(database) as connection:
        connection.execute("BEGIN")
        revision, imports_paused = history_state(connection)
        rows = connection.execute("SELECT * FROM history_listens ORDER BY ended_at DESC")
        for row in rows:
            day = datetime.fromisoformat(row["ended_at"]).astimezone(zone).date()
            days.add(day)
            if (day.month, day.day) == (selected.month, selected.day):
                matches[day].append(Listen.model_validate(dict(row)))

        imports = connection.execute(
            """
            SELECT report FROM history_imports
            ORDER BY (json_extract(report, '$.status') = 'review') DESC, rowid DESC LIMIT 30
            """,
        )
        reports = [ImportReport.model_validate_json(row["report"]) for row in imports]

    memories = [
        day_memory(day, items)
        for day, items in sorted(matches.items(), reverse=True)
    ]
    nearby = None
    if not memories and days:
        origin = date(2000, selected.month, selected.day)
        def distance(day):
            delta = abs((date(2000, day.month, day.day) - origin).days)
            return min(delta, 366 - delta), -day.toordinal()

        nearby = min(days, key=distance)

    return HistoryOverview(
        revision=revision,
        imports_paused=imports_paused,
        first_day=min(days, default=None),
        last_day=max(days, default=None),
        nearby_day=nearby,
        memories=memories,
        reports=reports,
    )


@dataclass
class ListeningTotal:
    played_ms: int = 0
    plays: int = 0

    def add(self, milliseconds):
        self.played_ms += milliseconds
        self.plays += 1


def rank_music(totals):
    ordered = sorted(totals.items(), key=lambda pair: pair[1].played_ms, reverse=True)
    return [
        MusicTotal(
            label=f"{title} · {artist}",
            title=title,
            artist=artist,
            played_ms=total.played_ms,
            plays=total.plays,
        )
        for (title, artist), total in ordered
    ]


def read_history(database, start, end, zone, offset, selected_artists=()):
    conditions = []
    parameters = []
    if start:
        conditions.append("ended_at >= ?")
        parameters.append(datetime.combine(start, time.min, zone).astimezone(timezone.utc).isoformat())
    if end and end < date.max:
        conditions.append("ended_at < ?")
        stop = datetime.combine(end + timedelta(days=1), time.min, zone)
        parameters.append(stop.astimezone(timezone.utc).isoformat())
    if selected_artists:
        placeholders = ", ".join("?" for _ in selected_artists)
        conditions.append(f"COALESCE(artist, 'Unknown artist') IN ({placeholders})")
        parameters.extend(selected_artists)

    where = " WHERE " + " AND ".join(conditions) if conditions else ""
    hourly = start is not None and start == end
    activity = defaultdict(ListeningTotal)
    months = defaultdict(ListeningTotal)
    artists = defaultdict(ListeningTotal)
    tracks = defaultdict(ListeningTotal)
    albums = defaultdict(ListeningTotal)
    page = []
    streams = 0
    played_ms = 0
    with history_database(database) as connection:
        connection.execute("BEGIN")
        available_artists = [
            row["name"] for row in connection.execute(
                """
                SELECT DISTINCT COALESCE(artist, 'Unknown artist') AS name
                FROM history_listens ORDER BY name COLLATE NOCASE, name
                """,
            )
        ]
        rows = connection.execute(
            "SELECT * FROM history_listens" + where + " ORDER BY ended_at DESC, id",
            parameters,
        )
        for row in rows:
            if offset <= streams < offset + PAGE_SIZE:
                page.append(Listen.model_validate(dict(row)))
            streams += 1
            duration = row["played_ms"]
            played_ms += duration
            local = datetime.fromisoformat(row["ended_at"]).astimezone(zone)
            artist = row["artist"] or "Unknown artist"
            period = (local.date(), local.hour if hourly else None, artist if selected_artists else None)
            activity[period].add(duration)
            months[local.date().isoformat()[:7]].add(duration)
            artists[artist].add(duration)
            tracks[row["title"], artist].add(duration)
            albums[row["album"] or "Unknown album", artist].add(duration)

    return HistoryPage(
        streams=streams,
        played_ms=played_ms,
        artists=[
            HistoryTotal(label=name, played_ms=total.played_ms, plays=total.plays)
            for name, total in sorted(artists.items(), key=lambda pair: pair[1].played_ms, reverse=True)
        ],
        tracks=rank_music(tracks),
        albums=rank_music(albums),
        listens=page,
        offset=offset,
        available_artists=available_artists,
        months=[
            HistoryTotal(label=month, played_ms=total.played_ms, plays=total.plays)
            for month, total in sorted(months.items())
        ],
        activity=[
            ListeningPeriod(
                day=day,
                hour=hour,
                artist=name,
                played_ms=total.played_ms,
                plays=total.plays,
            )
            for (day, hour, name), total in sorted(activity.items())
        ],
    )
