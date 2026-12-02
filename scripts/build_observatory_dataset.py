"""Build Observatory's daily facts from extracted ListenBrainz listens shards."""

import argparse
import csv
import json
import os
import tempfile
from datetime import date, datetime, timezone
from pathlib import Path
from uuid import UUID

import duckdb

DEFAULT_OUTPUT = Path(__file__).resolve().parents[1] / "data" / "observatory.parquet"
COLUMNS = (
    "day", "artist_id", "artist_name", "recording_id", "recording_name",
    "recording_year", "album_id", "album_name", "album_year",
)
CSV_TYPES = dict(zip(COLUMNS, (
    "DATE", "UUID", "VARCHAR", "UUID", "VARCHAR", "SMALLINT", "UUID", "VARCHAR", "SMALLINT",
), strict=True))


def mbid(value):
    try:
        return str(UUID(value))
    except (ValueError, TypeError, AttributeError):
        return None


def read_catalog(path, key):
    if path is None:
        return {}
    with path.open(encoding="utf-8-sig", newline="") as source:
        return {str(UUID(row[key])): row for row in csv.DictReader(source)}


def artist_credits(metadata, mapping, additional):
    credits = {}
    for artist in mapping.get("artists") or []:
        identifier = mbid(artist.get("artist_mbid"))
        name = artist.get("artist_credit_name")
        if identifier and name:
            credits[identifier] = name
    if credits:
        return credits

    identifiers = mapping.get("artist_mbids") or additional.get("artist_mbids") or []
    names = additional.get("artist_names") or []
    if len(identifiers) == 1 and len(names) != 1:
        names = [metadata.get("artist_name")]
    return {
        identifier: name
        for raw_id, name in zip(identifiers, names)
        if (identifier := mbid(raw_id)) and name
    }


def normalized_rows(listen, recording_catalog, release_catalog, selected, start, end, catalog):
    day = datetime.fromtimestamp(listen["listened_at"], tz=timezone.utc).date()
    if (start and day < start) or (end and day > end):
        return

    metadata = listen["track_metadata"]
    mapping = metadata.get("mbid_mapping") or {}
    additional = metadata.get("additional_info") or {}
    credits = artist_credits(metadata, mapping, additional)
    if selected and not selected.intersection(credits):
        return

    recording = mbid(mapping.get("recording_mbid") or additional.get("recording_mbid"))
    release = mbid(mapping.get("release_mbid") or additional.get("release_mbid"))
    title = mapping.get("recording_name") or metadata.get("track_name")
    recording_data = recording_catalog.get(recording)
    if recording_data is None:
        recording_data = catalog.recording(recording) if catalog else {}
    album = release_catalog.get(release)
    if album is None:
        album = catalog.album(release) if catalog else {}
    for artist, name in credits.items():
        if not selected or artist in selected:
            yield (
                day, artist, name, recording, title, recording_data.get("release_year"),
                album.get("album_id"), album.get("album_name"), album.get("release_year"),
            )


def build(shards, output, recordings=None, albums=None, artists=(), start=None, end=None, catalog=None):
    recording_catalog = read_catalog(recordings, "recording_id")
    release_catalog = read_catalog(albums, "release_id")
    selected = {str(UUID(artist)) for artist in artists}
    output.parent.mkdir(parents=True, exist_ok=True)
    indexed = 0
    skipped = 0
    with tempfile.TemporaryDirectory(dir=output.parent) as temporary:
        folder = Path(temporary)
        csv_path = folder / "facts.csv"
        parquet_path = folder / "facts.parquet"
        with csv_path.open("w", newline="", encoding="utf-8") as target:
            writer = csv.writer(target)
            writer.writerow(COLUMNS)
            for shard in sorted(set(path.resolve() for path in shards)):
                with shard.open(encoding="utf-8") as source:
                    for line in source:
                        if not line.strip():
                            continue
                        try:
                            rows = list(normalized_rows(
                                json.loads(line), recording_catalog, release_catalog,
                                selected, start, end, catalog,
                            ))
                        except (ValueError, TypeError, KeyError, AttributeError, OverflowError):
                            skipped += 1
                            continue
                        writer.writerows(rows)
                        indexed += bool(rows)

        with duckdb.connect() as connection:
            connection.read_csv(
                str(csv_path), header=True, columns=CSV_TYPES, auto_detect=False,
            ).create_view("raw_facts")
            connection.sql("""
                SELECT *, count(*) AS listens
                FROM raw_facts
                GROUP BY ALL
                ORDER BY day, artist_id
            """).write_parquet(str(parquet_path))
        os.replace(parquet_path, output)
    return indexed, skipped


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("shards", nargs="+", type=Path, help="Extracted ListenBrainz .listens files")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--recordings", type=Path, help="Recording release-year CSV")
    parser.add_argument("--albums", type=Path, help="Release-to-album catalogue CSV")
    parser.add_argument("--artist", action="append", type=UUID, default=[])
    parser.add_argument("--musicbrainz", action="store_true", help="Enrich a small, artist-filtered index")
    parser.add_argument("--start", type=date.fromisoformat)
    parser.add_argument("--end", type=date.fromisoformat)
    args = parser.parse_args()
    if args.start and args.end and args.start > args.end:
        parser.error("--end must be on or after --start")
    catalog = None
    if args.musicbrainz:
        if not args.artist:
            parser.error("--musicbrainz requires at least one --artist filter")
        from observatory_catalog import MusicBrainzCatalog

        catalog = MusicBrainzCatalog(args.output.with_suffix(".catalog.json"))

    indexed, skipped = build(
        args.shards, args.output, args.recordings, args.albums, args.artist, args.start, args.end, catalog,
    )
    print(f"Indexed {indexed:,} mapped community listens. Skipped {skipped:,} malformed rows.")


if __name__ == "__main__":
    main()
