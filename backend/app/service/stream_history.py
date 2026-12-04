import csv
from collections import Counter
from datetime import date

from app.schema.kworb import KworbArtist, KworbMonth, KworbPerformance, KworbRank
from app.service.kworb import DATA_DIRECTORY

HISTORY_FILE = DATA_DIRECTORY / "observatory-stream-history.csv"
REQUIRED_FIELDS = {"date", "artist_id", "item_type", "item_id", "title", "streams", "release_year"}


def history_rows():
    seen = set()
    with HISTORY_FILE.open(encoding="utf-8-sig", newline="") as source:
        rows = csv.DictReader(source)
        if not REQUIRED_FIELDS.issubset(rows.fieldnames or []):
            raise ValueError("Historical CSV headers do not match the documented format.")
        for row in rows:
            day = date.fromisoformat(row["date"])
            artist, kind, identifier = (row[field].strip() for field in ("artist_id", "item_type", "item_id"))
            title = row["title"].strip()
            count = int(row["streams"])
            year = row["release_year"].strip()
            if kind not in {"song", "album"} or not artist or not identifier or not title or count < 0:
                raise ValueError("Historical CSV contains an invalid stream record.")
            if year and (len(year) != 4 or not year.isascii() or not year.isdecimal() or int(year) == 0):
                raise ValueError("Historical CSV contains an invalid release year.")
            key = (day, artist, kind, identifier)
            if key in seen:
                raise ValueError("Historical CSV contains duplicate item dates.")
            seen.add(key)
            yield day, artist, kind, identifier, title, count, year, (row.get("artist_name") or artist).strip() or artist


def history_artist_index():
    if not HISTORY_FILE.is_file():
        return {}
    return {
        artist: KworbArtist(id=artist, name=name)
        for _, artist, _, _, _, _, _, name in history_rows()
    }


def has_history_file() -> bool:
    return HISTORY_FILE.is_file()


def historical_streams(artists, start, end, release_year, *, rows=None, song_limit=10):
    if rows is None:
        if not has_history_file():
            return None
        rows = history_rows()
    selected = {artist.id for artist in artists}
    counts = {artist.id: {"song": Counter(), "album": Counter()} for artist in artists}
    months = {artist.id: Counter() for artist in artists}
    names = {}
    for day, artist, kind, identifier, title, count, year, _ in rows:
        if artist not in selected or not start <= day <= end:
            continue
        if release_year is not None and year != str(release_year):
            continue
        counts[artist][kind][identifier] += count
        names[artist, kind, identifier] = title
        if kind == "song":
            months[artist][day.replace(day=1)] += count

    def ranks(artist, kind):
        limit = song_limit if kind == "song" else 10
        return [
            KworbRank(id=identifier, title=names[artist, kind, identifier], streams=streams)
            for identifier, streams in counts[artist][kind].most_common(limit)
        ]

    return [
        KworbPerformance(
            artist=artist,
            streams=sum(months[artist.id].values()) if months[artist.id] else None,
            trend=[
                KworbMonth(month=month, streams=streams)
                for month, streams in sorted(months[artist.id].items())
            ],
            songs=ranks(artist.id, "song"),
            albums=ranks(artist.id, "album"),
            observed_tracks=len(counts[artist.id]["song"]),
        )
        for artist in artists
    ]
