import hashlib
import json
from datetime import datetime, timezone
from pathlib import PurePosixPath
from zipfile import BadZipFile, ZipFile

from app.schema.time_capsule import Listen

MAX_MEMBER_BYTES = 64 * 1024 * 1024
MAX_HISTORY_BYTES = 256 * 1024 * 1024


class HistoryArchiveError(ValueError):
    pass


def optional_text(value):
    return value.strip() or None if isinstance(value, str) else None


def parse_listen(row):
    if not isinstance(row, dict):
        raise ValueError("Expected a listening record.")
    timestamp = row.get("ts")
    played_ms = row.get("ms_played")
    title = optional_text(row.get("master_metadata_track_name"))
    if not isinstance(timestamp, str) or type(played_ms) is not int:
        raise ValueError("Expected a timestamp and integer duration.")
    ended_at = datetime.fromisoformat(timestamp.replace("Z", "+00:00"))
    if ended_at.tzinfo is None or not 0 <= played_ms <= 2**53 - 1:
        raise ValueError("Expected a timezone and nonnegative duration.")
    # The music timeline excludes podcasts, audiobooks, and unidentified items.
    if title is None and any(row.get(key) for key in (
        "episode_name", "episode_uri", "audiobook_uri", "audiobook_chapter_uri",
    )):
        return None
    if title is None:
        raise ValueError("Missing track title.")

    listen = Listen(
        ended_at=ended_at.astimezone(timezone.utc),
        title=title,
        artist=optional_text(row.get("master_metadata_album_artist_name")),
        album=optional_text(row.get("master_metadata_album_album_name")),
        played_ms=played_ms,
        skipped=row.get("skipped") if type(row.get("skipped")) is bool else None,
    )
    uri = optional_text(row.get("spotify_track_uri"))
    identity = (uri,) if uri else (listen.title, listen.artist, listen.album)
    key_fields = (listen.ended_at.isoformat(), played_ms, *identity)
    key = hashlib.sha256(json.dumps(key_fields).encode()).hexdigest()
    return key, listen


def read_history_archive(source):
    records = []
    rejected = 0
    try:
        with ZipFile(source) as archive:
            entries = [
                item for item in archive.infolist()
                if PurePosixPath(item.filename).name.lower().startswith(
                    "streaming_history_audio_",
                )
                and item.filename.lower().endswith(".json")
                and not item.is_dir()
            ]
            if not entries:
                raise HistoryArchiveError("No extended streaming history audio files found.")
            if (
                any(item.file_size > MAX_MEMBER_BYTES for item in entries)
                or sum(item.file_size for item in entries) > MAX_HISTORY_BYTES
            ):
                raise HistoryArchiveError("The listening history exceeds the import size limit.")

            for entry in entries:
                rows = json.loads(archive.read(entry))
                if not isinstance(rows, list):
                    raise HistoryArchiveError("A history file does not contain a list of streams.")
                for row in rows:
                    try:
                        record = parse_listen(row)
                    except (ValueError, OverflowError):
                        rejected += 1
                    else:
                        if record is not None:
                            records.append(record)
    except (BadZipFile, RuntimeError, NotImplementedError, UnicodeError, json.JSONDecodeError) as error:
        raise HistoryArchiveError("Could not read the streaming history ZIP.") from error

    return records, rejected
