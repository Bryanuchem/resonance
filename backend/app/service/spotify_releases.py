import json
import os
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from hashlib import sha256
from pathlib import Path
from tempfile import NamedTemporaryFile

import httpx


def valid_release_date(value: object) -> str | None:
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{4}(?:-[0-9]{2}){0,2}", value):
        return None
    try:
        date.fromisoformat(value + {4: "-01-01", 7: "-01", 10: ""}[len(value)])
    except ValueError:
        return None
    return value


def release_dates(directory: Path) -> dict[str, str]:
    """Read locally reviewed release dates by exact track ID."""
    path = directory / "spotify-release-dates.json"
    try:
        observations = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    if not isinstance(observations, dict):
        return {}

    dates = {}
    for track_id, releases in observations.items():
        if isinstance(releases, dict):
            verified = [day for value in releases.values() if (day := valid_release_date(value))]
            if verified:
                dates[track_id] = min(verified)
    return dates


def recording_release_date(client: httpx.Client, track_id: str, token: str) -> str | None:
    """Find the earliest Spotify release among tracks sharing the recording's ISRC."""
    base = "https://api.spotify.com/v1"
    headers = {"Authorization": f"Bearer {token}"}
    track = recording_json(client, f"{base}/tracks/{track_id}", headers=headers)
    if track.get("id") != track_id:
        return None
    isrc = (track.get("external_ids") or {}).get("isrc")
    if not isrc:
        return None

    dates = []
    offset = 0
    while True:
        response = recording_json(
            client,
            f"{base}/search",
            headers=headers,
            params={"q": f"isrc:{isrc}", "type": "track", "limit": 10, "offset": offset},
        )
        results = response["tracks"]
        for edition in [track, *results["items"]]:
            if (edition.get("external_ids") or {}).get("isrc") != isrc:
                continue
            released = valid_release_date((edition.get("album") or {}).get("release_date"))
            if released:
                dates.append(released)
        if not results.get("next") or not results["items"]:
            break
        offset += len(results["items"])
    return min(dates) if dates else None


def recording_json(client: httpx.Client, url: str, **kwargs) -> dict:
    for attempt in range(3):
        response = client.get(url, **kwargs)
        if attempt < 2 and response.status_code in {429, 502, 503, 504}:
            retry_after = response.headers.get("Retry-After", "")
            if not retry_after.isdecimal() or int(retry_after) <= 60:
                time.sleep(2 ** attempt)
                continue
        response.raise_for_status()
        return response.json()
    raise RuntimeError("Spotify request retries exhausted.")


class SpotifyReleaseIndex:
    retry_after = 300

    def __init__(self):
        self.worker = ThreadPoolExecutor(max_workers=4, thread_name_prefix="spotify-releases")
        self.request_lock = threading.Lock()
        self.next_request = 0.0
        self.rate_limit_until = 0.0
        self.recording_client = httpx.Client(timeout=12, event_hooks={
            "request": [self.pace_request],
            "response": [self.observe_rate_limit],
        })
        self.lock = threading.Lock()
        self.pending = set()
        self.failures = {}
        self.rejected_token = None

    def needs_reconnection(self, token: str) -> bool:
        with self.lock:
            return self.rejected_token == sha256(token.encode()).digest()

    def pace_request(self, _request: httpx.Request):
        while True:
            with self.request_lock:
                now = time.monotonic()
                wait = self.next_request - now
                if wait <= 0:
                    self.next_request = now + 0.2
                    return
            if wait > 60:
                raise httpx.RequestError("Spotify release metadata is temporarily rate limited.")
            time.sleep(wait)

    def observe_rate_limit(self, response: httpx.Response):
        if response.status_code == 429:
            retry_after = response.headers.get("Retry-After", "")
            delay = int(retry_after) if retry_after.isdecimal() else 10
            with self.request_lock:
                self.rate_limit_until = max(self.rate_limit_until, time.time() + delay)
                self.next_request = max(self.next_request, time.monotonic() + delay)

    def retry_at(self, directory: Path) -> float | None:
        try:
            saved = float((directory / "spotify-recording-releases" / ".retry-until").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            saved = 0.0
        with self.request_lock:
            self.rate_limit_until = max(saved, self.rate_limit_until)
            remaining = self.rate_limit_until - time.time()
            if remaining > 0:
                self.next_request = max(self.next_request, time.monotonic() + remaining)
            if remaining > 60:
                return self.rate_limit_until
        return None

    def pending_count(
        self, directory: Path, track_ids: set[str], known: dict[str, str], token: str,
    ) -> int:
        now = time.monotonic()
        cache = directory / "spotify-recording-releases"
        paused = bool(self.retry_at(directory))
        if self.needs_reconnection(token):
            return 0
        with self.lock:
            missing = {(cache, track_id) for track_id in track_ids - known.keys()}
            self.failures = {
                key: expiry for key, expiry in self.failures.items() if expiry > now
            }
            eligible = missing - self.failures.keys()
            if not paused:
                available = max(0, 4 - len(self.pending))
                for work in sorted(eligible - self.pending)[:available]:
                    self.pending.add(work)
                    self.worker.submit(self.collect, *work, token)
            return len(missing) if paused else len(eligible)

    def collect(self, cache: Path, track_id: str, token: str):
        key = (cache, track_id)
        complete = False
        try:
            target = cache / f"{track_id}.txt"
            if track_id not in cached_dates(cache, {track_id}):
                released = recording_release_date(self.recording_client, track_id, token)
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
        except httpx.HTTPStatusError as error:
            if error.response.status_code == 401:
                with self.lock:
                    self.rejected_token = sha256(token.encode()).digest()
        except (OSError, httpx.HTTPError, KeyError, ValueError):
            return
        finally:
            if not complete:
                with self.request_lock:
                    if self.rate_limit_until - time.time() > 60:
                        try:
                            cache.mkdir(parents=True, exist_ok=True)
                            (cache / ".retry-until").write_text(str(self.rate_limit_until), encoding="utf-8")
                        except OSError:
                            pass
            with self.lock:
                if not complete:
                    self.failures[key] = time.monotonic() + self.retry_after
                self.pending.discard(key)


spotify_release_index = SpotifyReleaseIndex()


def indexed_dates(directory: Path, track_ids: set[str]) -> dict[str, str]:
    dates = release_dates(directory)
    for track_id, indexed in cached_dates(directory / "spotify-recording-releases", track_ids).items():
        dates[track_id] = min(indexed, dates.get(track_id, indexed))
    return dates


def cached_dates(directory: Path, track_ids: set[str]) -> dict[str, str]:
    dates = {}
    for track_id in track_ids:
        try:
            path = directory / f"{track_id}.txt"
            value = valid_release_date(path.read_text(encoding="utf-8").strip())
            if value:
                dates[track_id] = value
        except OSError:
            continue
    return dates
