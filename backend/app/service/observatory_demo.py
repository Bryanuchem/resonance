from datetime import date, timedelta

from app.schema.kworb import KworbArtist, KworbPerformance, KworbRank
from app.service.kworb import rank_by_daily_streams
from app.service.stream_history import historical_streams

CATALOGUE = (
    ("Morrowfield", "Paper Moons", "A Map of Quiet", "Amber Sky", "Tidal Maps"),
    ("Hollow Coast", "Night Ferry", "Borrowed Tides", "Breakwater", "Low Harbour"),
    ("The Lantern Hours", "Station Glass", "Morning Signals", "Soft Static", "Arc Lamps"),
    ("Cinder Radio", "Slow Orbit", "Glass Weather", "Antenna", "Faint Reception"),
    ("Bracken Vale", "Green Hour", "Rooms of Rain", "First Frost", "Small Seasons"),
    ("Mile Marker", "Northbound", "Pavement Light", "After the Toll", "Two Lanes"),
)
ARTISTS = {
    f"demo-observatory-{index}": KworbArtist(id=f"demo-observatory-{index}", name=row[0])
    for index, row in enumerate(CATALOGUE)
}
SNAPSHOT = date(2026, 11, 30)
MONTHLY_ACTIVITY = (72, 83, 78, 98, 89, 124, 112, 130, 105, 119, 141, 133)


def catalogue(artists, release_year, *, sort_by="cumulative", song_limit=10):
    year = date.today().year - 1
    first = date(year, 1, 1)
    last = date(year, 12, 31)
    history = historical_streams(
        artists, first, last, release_year, rows=history_rows(artists, first, last),
    )
    results = [snapshot(artist, release_year, sort_by=sort_by) for artist in artists]
    for result, timeline in zip(results, history, strict=True):
        result.trend = timeline.trend
        result.songs = result.songs[:song_limit]
    return results


def credits(track_id: str) -> list[str]:
    if not track_id.startswith("Demo"):
        return []
    key = f"demo-observatory-{track_id[4:6].lstrip('0') or '0'}"
    artist = ARTISTS.get(key)
    if not artist:
        return []
    if track_id.endswith("2"):
        return ["Fern Atlas", artist.name]
    return [artist.name, "Fern Atlas"] if track_id.endswith("1") else [artist.name]


def history_rows(artists: list[KworbArtist], start: date, end: date):
    """Simulate daily counts so the demo uses the same date filters as a local import."""
    year = date.today().year - 1
    first = max(start, date(year, 1, 1))
    last = min(end, date(year, 12, 31))
    song_sets = [(artist, snapshot(artist, None).songs) for artist in artists]

    for offset in range((last - first).days + 1):
        day = first + timedelta(days=offset)
        for artist, songs in song_sets:
            is_hollow_coast = artist.name == "Hollow Coast"
            if is_hollow_coast and day.month == 5:
                continue
            activity = MONTHLY_ACTIVITY[(day.month - 1 + 3 * is_hollow_coast) % 12]
            for song in songs:
                count = (song.daily or 0) * activity // 100
                release_year = song.release_date[:4] if song.release_date else ""
                yield day, artist.id, "song", song.id, song.title, count, release_year, artist.name


def snapshot(artist: KworbArtist, release_year: int | None, *, sort_by="cumulative") -> KworbPerformance:
    index = int(artist.id.rsplit("-", 1)[1])
    _, *titles = CATALOGUE[index]
    streams = 900_000 * (6 - index)
    songs = [
        KworbRank(
            id=f"Demo{index:02d}{position:016d}",
            title=f"{title} (feat. {artist.name})" if position == 2 else title,
            streams=streams // (position + 1),
            daily=streams // (500, 1000, 750, 2000)[position],
            credit="feature" if position == 2 else "lead",
            release_date=day,
        )
        for position, (title, day) in enumerate(zip(titles, ("2023", "2024-06", "2024-10-15", None)))
    ]
    unknown = sum(song.release_date is None for song in songs)
    albums = [] if release_year else [
        KworbRank(id=f"demo-album-{index}", title=f"{titles[-1]} Suites", streams=streams * 2),
    ]
    if release_year:
        songs = [song for song in songs if song.release_date and song.release_date[:4] == str(release_year)]
    if sort_by == "daily":
        songs = rank_by_daily_streams(songs)
    lead = sum(song.streams for song in songs if song.credit == "lead")
    feature = sum(song.streams for song in songs if song.credit == "feature")
    solo = sum(song.streams for song in songs if len(credits(song.id)) == 1)
    return KworbPerformance(
        artist=artist,
        streams=lead + feature if songs else None,
        daily=sum(song.daily or 0 for song in songs) if not release_year else None,
        songs_as_of=SNAPSHOT,
        albums_as_of=SNAPSHOT if albums else None,
        songs=songs,
        albums=albums,
        trend=[],
        observed_tracks=len(songs),
        lead_streams=lead if songs else None,
        solo_streams=solo if songs else None,
        feature_streams=feature if songs else None,
        release_tracks_total=len(titles),
        release_tracks_pending=0,
        undated_tracks=unknown,
    )
