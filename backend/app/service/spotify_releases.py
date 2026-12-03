import json
import os
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path
from tempfile import NamedTemporaryFile

import httpx
from bs4 import BeautifulSoup, SoupStrainer


def release_dates(directory: Path) -> dict[str, date]:
    """Read verified Spotify dates by track ID, retaining the earliest observation."""
    path = directory / "spotify-release-dates.json"
    if not path.is_file():
        return {}

    observations = json.loads(path.read_text(encoding="utf-8"))
    return {
        track_id: min(date.fromisoformat(day) for day in releases.values())
        for track_id, releases in observations.items()
        if releases
    }


def lookup(client: httpx.Client, track_id: str) -> dict[str, str]:
    try:
        response = client.get(f"/track/{track_id}")
        response.raise_for_status()
        document = BeautifulSoup(response.text, "html.parser", parse_only=SoupStrainer("meta"))
        metadata = {
            tag.get("property") or tag.get("name"): tag.get("content")
            for tag in document.find_all("meta")
        }
        album = metadata.get("music:album")
        released = metadata.get("music:release_date")
        if album and released:
            return {album: date.fromisoformat(released).isoformat()}
    except (httpx.HTTPError, ValueError):
        return {}
    return {}


class SpotifyReleaseIndex:
    retry_after = 300

    def __init__(self):
        self.worker = ThreadPoolExecutor(max_workers=4, thread_name_prefix="spotify-releases")
        self.client = httpx.Client(base_url="https://open.spotify.com", timeout=12)
        self.lock = threading.Lock()
        self.pending = set()
        self.failures = {}

    def pending_count(self, directory: Path, track_ids: set[str], known: dict[str, date]) -> int:
        now = time.monotonic()
        with self.lock:
            missing = {(directory, track_id) for track_id in track_ids - known.keys()}
            self.failures = {
                key: expiry for key, expiry in self.failures.items() if expiry > now
            }
            queued = missing - self.pending - self.failures.keys()
            if queued:
                self.pending.update(queued)
                for directory, track_id in sorted(queued):
                    self.worker.submit(self.collect, directory, track_id)
            return len(missing & self.pending)

    def collect(self, directory: Path, track_id: str):
        key = (directory, track_id)
        complete = False
        try:
            cache = directory / "spotify-releases"
            target = cache / f"{track_id}.txt"
            if not target.is_file():
                releases = lookup(self.client, track_id)
                if not releases:
                    return
                cache.mkdir(parents=True, exist_ok=True)
                with NamedTemporaryFile(mode="w", dir=cache, delete=False, encoding="utf-8") as file:
                    temporary = Path(file.name)
                    file.write(min(releases.values()))
                try:
                    os.replace(temporary, target)
                finally:
                    temporary.unlink(missing_ok=True)
            complete = True
        except OSError:
            return
        finally:
            with self.lock:
                if not complete:
                    self.failures[key] = time.monotonic() + self.retry_after
                self.pending.discard(key)


spotify_release_index = SpotifyReleaseIndex()


def indexed_dates(directory: Path, track_ids: set[str]) -> dict[str, date]:
    dates = release_dates(directory)
    for track_id in track_ids:
        try:
            path = directory / "spotify-releases" / f"{track_id}.txt"
            indexed = date.fromisoformat(path.read_text(encoding="utf-8"))
            dates[track_id] = min(indexed, dates.get(track_id, indexed))
        except (OSError, ValueError):
            continue
    return dates
