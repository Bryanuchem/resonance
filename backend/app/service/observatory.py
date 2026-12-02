from datetime import date
from pathlib import Path
from uuid import UUID

from app.database.observatory import observatory_data
from app.schema.observatory import (
    Artist,
    ArtistPerformance,
    ObservatoryComparison,
    RankedListen,
    TrendPoint,
)


def search_artists(dataset: Path, term: str) -> list[Artist]:
    with observatory_data(dataset) as connection:
        rows = connection.execute("""
            SELECT artist_id, min(artist_name) AS name
            FROM community_listens
            WHERE contains(lower(artist_name), lower(?))
            GROUP BY artist_id
            ORDER BY starts_with(lower(name), lower(?)) DESC, lower(name), artist_id
            LIMIT 20
        """, [term, term]).fetchall()
    return [Artist(id=identifier, name=name) for identifier, name in rows]


def compare_artists(
    dataset: Path,
    artists: list[UUID],
    start: date | None,
    end: date | None,
    release_year: int | None,
) -> ObservatoryComparison:
    with observatory_data(dataset) as connection:
        coverage_start, coverage_end = connection.execute(
            "SELECT min(day), max(day) FROM community_listens",
        ).fetchone()
        connection.execute("""
            CREATE TEMP TABLE selected AS
            SELECT * FROM community_listens
            WHERE artist_id IN (SELECT unnest(?::UUID[]))
        """, [artists])
        names = dict(connection.execute("""
            SELECT artist_id, min(artist_name) FROM selected GROUP BY artist_id
        """).fetchall())
        connection.execute("""
            CREATE TEMP TABLE listening_period AS
            SELECT * FROM selected
            WHERE (?::DATE IS NULL OR day >= ?)
                AND (?::DATE IS NULL OR day <= ?)
        """, [start, start, end, end])
        trend_rows = connection.execute("""
            SELECT artist_id, date_trunc('month', day)::DATE, sum(listens)
            FROM listening_period
            WHERE (?::SMALLINT IS NULL OR recording_year = ?)
            GROUP BY artist_id, 2
            ORDER BY 2
        """, [release_year, release_year]).fetchall()
        trends = {artist: [] for artist in artists}
        for artist, month, total in trend_rows:
            trends[artist].append(TrendPoint(month=month, listens=total))

        songs = ranked_listens(connection, "recording", artists, release_year)
        albums = ranked_listens(connection, "album", artists, release_year)

    return ObservatoryComparison(
        coverage_start=coverage_start,
        coverage_end=coverage_end,
        artists=[
            ArtistPerformance(
                artist=Artist(id=artist, name=names[artist]),
                listens=sum(point.listens for point in trends[artist]),
                trend=trends[artist],
                songs=songs[artist],
                albums=albums[artist],
            )
            for artist in artists if artist in names
        ],
    )


def ranked_listens(connection, entity, artists, release_year):
    # Column identifiers are internal constants supplied by compare_artists.
    rows = connection.execute(f"""
        SELECT artist_id, {entity}_id, min({entity}_name) AS title, sum(listens) AS total
        FROM listening_period
        WHERE {entity}_id IS NOT NULL AND {entity}_name IS NOT NULL
            AND (?::SMALLINT IS NULL OR {entity}_year = ?)
        GROUP BY artist_id, {entity}_id
        QUALIFY row_number() OVER (
            PARTITION BY artist_id ORDER BY total DESC, title, {entity}_id
        ) <= 10
        ORDER BY artist_id, total DESC, title, {entity}_id
    """, [release_year, release_year]).fetchall()
    results = {artist: [] for artist in artists}
    for artist, identifier, title, total in rows:
        results[artist].append(RankedListen(id=identifier, title=title, listens=total))
    return results
