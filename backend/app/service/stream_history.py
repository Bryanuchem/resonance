import csv
from collections import Counter
from datetime import date

from app.schema.kworb import KworbMonth, KworbPerformance, KworbRank
from app.service.kworb import DATA_DIRECTORY

HISTORY_FILE = DATA_DIRECTORY / "observatory-stream-history.csv"
REQUIRED_FIELDS = {"date", "artist_id", "item_type", "item_id", "title", "streams", "release_year"}


def historical_streams(artists, start, end, release_year):
    if not HISTORY_FILE.is_file():
        return None

    selected = {artist.id for artist in artists}
    counts = {artist.id: {"song": Counter(), "album": Counter()} for artist in artists}
    months = {artist.id: Counter() for artist in artists}
    names = {}
    seen = set()

    with HISTORY_FILE.open(encoding="utf-8-sig", newline="") as source:
        rows = csv.DictReader(source)
        if not REQUIRED_FIELDS.issubset(rows.fieldnames or []):
            raise ValueError("Historical CSV headers do not match the documented format.")
        for row in rows:
            artist = row["artist_id"]
            if artist not in selected:
                continue
            day = date.fromisoformat(row["date"])
            if not start <= day <= end:
                continue
            kind, identifier = row["item_type"], row["item_id"]
            count = int(row["streams"])
            if kind not in {"song", "album"} or not identifier or not row["title"] or count < 0:
                raise ValueError("Historical CSV contains an invalid stream record.")
            key = (day, artist, kind, identifier)
            if key in seen:
                raise ValueError("Historical CSV contains duplicate item dates.")
            seen.add(key)
            if release_year is not None and row["release_year"] != str(release_year):
                continue
            counts[artist][kind][identifier] += count
            names[artist, kind, identifier] = row["title"]
            if kind == "song":
                months[artist][day.replace(day=1)] += count

    def ranks(artist, kind):
        return [
            KworbRank(id=identifier, title=names[artist, kind, identifier], streams=streams)
            for identifier, streams in counts[artist][kind].most_common(10)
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
        )
        for artist in artists
    ]
