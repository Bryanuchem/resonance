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


def recording_release_date(client: httpx.Client, track_id: str, token: str) -> str | None:
    """Find the earliest Spotify release among tracks sharing the recording's ISRC."""
    base = "https://api.spotify.com/v1"
    headers = {"Authorization": f"Bearer {token}"}
    response = client.get(f"{base}/tracks/{track_id}", headers=headers)
    response.raise_for_status()
    track = response.json()
    isrc = (track.get("external_ids") or {}).get("isrc")
    if not isrc:
        return None

    dates = []
    offset = 0
    while True:
        response = client.get(
            f"{base}/search",
            headers=headers,
            params={"q": f"isrc:{isrc}", "type": "track", "limit": 10, "offset": offset},
        )
        response.raise_for_status()
        results = response.json()["tracks"]
        for edition in [track, *results["items"]]:
            if (edition.get("external_ids") or {}).get("isrc") != isrc:
                continue
            released = (edition.get("album") or {}).get("release_date")
            if released:
                try:
                    dates.append(date.fromisoformat(released))
                except ValueError:
                    continue
        if not results.get("next") or not results["items"]:
            break
        offset += len(results["items"])
    return min(dates).isoformat() if dates else None


class SpotifyReleaseIndex:
    retry_after = 300

    def __init__(self):
        self.worker = ThreadPoolExecutor(max_workers=4, thread_name_prefix="spotify-releases")
        self.client = httpx.Client(base_url="https://open.spotify.com", timeout=12)
        self.lock = threading.Lock()
        self.pending = set()
        self.failures = {}

    def pending_count(
        self, directory: Path, track_ids: set[str], known: dict[str, date], token: str | None = None,
    ) -> int:
        now = time.monotonic()
        cache_name = "spotify-recording-releases" if token else "spotify-releases"
        with self.lock:
            missing = {(directory / cache_name, track_id) for track_id in track_ids - known.keys()}
            self.failures = {
                key: expiry for key, expiry in self.failures.items() if expiry > now
            }
            queued = missing - self.pending - self.failures.keys()
            if queued:
                self.pending.update(queued)
                for cache, track_id in sorted(queued):
                    self.worker.submit(self.collect, cache, track_id, token)
            return len(missing & self.pending)

    def collect(self, cache: Path, track_id: str, token: str | None):
        key = (cache, track_id)
        complete = False
        try:
            target = cache / f"{track_id}.txt"
            if not target.is_file():
                if token:
                    released = recording_release_date(self.client, track_id, token)
                else:
                    releases = lookup(self.client, track_id)
                    released = min(releases.values()) if releases else None
                if not released:
                    return
                cache.mkdir(parents=True, exist_ok=True)
                with NamedTemporaryFile(mode="w", dir=cache, delete=False, encoding="utf-8") as file:
                    temporary = Path(file.name)
                    file.write(released)
                try:
                    os.replace(temporary, target)
                finally:
                    temporary.unlink(missing_ok=True)
            complete = True
        except (OSError, httpx.HTTPError, KeyError, ValueError):
            return
        finally:
            with self.lock:
                if not complete:
                    self.failures[key] = time.monotonic() + self.retry_after
                self.pending.discard(key)


spotify_release_index = SpotifyReleaseIndex()


def indexed_dates(directory: Path, track_ids: set[str]) -> dict[str, date]:
    dates = release_dates(directory)
    for cache in ("spotify-releases", "spotify-recording-releases"):
        for track_id, indexed in cached_dates(directory / cache, track_ids).items():
            dates[track_id] = min(indexed, dates.get(track_id, indexed))
    return dates


def cached_dates(directory: Path, track_ids: set[str]) -> dict[str, date]:
    dates = {}
    for track_id in track_ids:
        try:
            path = directory / f"{track_id}.txt"
            dates[track_id] = date.fromisoformat(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
    return dates
