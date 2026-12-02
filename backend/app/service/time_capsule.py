from collections import Counter, defaultdict
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from app.database.time_capsule import history_database
from app.schema.time_capsule import (
    DayMemory, HistoryOverview, HistoryPage, HistoryTotal, ImportReport, Listen,
)

PAGE_SIZE = 50


def read_overview(database, selected: date, zone: ZoneInfo):
    days = set()
    matches = defaultdict(list)
    with history_database(database) as connection:
        rows = connection.execute("SELECT * FROM history_listens ORDER BY ended_at DESC")
        for row in rows:
            listen = Listen.model_validate(dict(row))
            day = listen.ended_at.astimezone(zone).date()
            days.add(day)
            if (day.month, day.day) == (selected.month, selected.day):
                matches[day].append(listen)

        imports = connection.execute(
            """
            SELECT report FROM history_imports
            ORDER BY (json_extract(report, '$.status') = 'review') DESC, rowid DESC LIMIT 30
            """,
        )
        reports = [ImportReport.model_validate_json(row["report"]) for row in imports]

    memories = [
        DayMemory(day=day, streams=len(items), played_ms=sum(item.played_ms for item in items),
                  highlight=max(items, key=lambda item: item.played_ms))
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
        first_day=min(days, default=None),
        last_day=max(days, default=None),
        nearby_day=nearby,
        memories=memories,
        reports=reports,
    )


def summarize(counter, limit=None):
    return [HistoryTotal(label=label, played_ms=value) for label, value in counter.most_common(limit)]


def read_history(database, start, end, zone, offset):
    conditions = []
    parameters = []
    if start:
        conditions.append("ended_at >= ?")
        parameters.append(datetime.combine(start, time.min, zone).astimezone(timezone.utc).isoformat())
    if end and end < date.max:
        conditions.append("ended_at < ?")
        stop = datetime.combine(end + timedelta(days=1), time.min, zone)
        parameters.append(stop.astimezone(timezone.utc).isoformat())

    where = " WHERE " + " AND ".join(conditions) if conditions else ""
    months = Counter()
    artists = Counter()
    tracks = Counter()
    page = []
    streams = 0
    played_ms = 0
    with history_database(database) as connection:
        rows = connection.execute(
            "SELECT * FROM history_listens" + where + " ORDER BY ended_at DESC, id",
            parameters,
        )
        for row in rows:
            item = Listen.model_validate(dict(row))
            if offset <= streams < offset + PAGE_SIZE:
                page.append(item)
            streams += 1
            played_ms += item.played_ms
            month = item.ended_at.astimezone(zone).strftime("%Y-%m")
            months[month] += item.played_ms
            artist = item.artist or "Unknown artist"
            artists[artist] += item.played_ms
            tracks[f"{item.title} · {artist}"] += item.played_ms

    return HistoryPage(
        streams=streams, played_ms=played_ms, artists=summarize(artists, 5),
        tracks=summarize(tracks, 5), listens=page, offset=offset,
        months=[HistoryTotal(label=month, played_ms=months[month]) for month in sorted(months)],
    )
