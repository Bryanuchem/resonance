"""Rate-limited MusicBrainz metadata for small, artist-filtered Observatory imports."""

import json
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen


def release_year(entity):
    value = entity.get("first-release-date") or ""
    year = value[:4]
    return int(year) if len(year) == 4 and year.isdecimal() and int(year) else None


class MusicBrainzCatalog:
    def __init__(self, cache_path):
        self.cache_path = cache_path
        self.cache = json.loads(cache_path.read_text(encoding="utf-8")) if cache_path.exists() else {}
        self.last_request = 0

    def lookup(self, entity, identifier, includes=""):
        key = f"{entity}/{identifier}"
        if key not in self.cache:
            time.sleep(max(0, 1.1 - (time.monotonic() - self.last_request)))
            self.last_request = time.monotonic()
            url = f"https://musicbrainz.org/ws/2/{key}?fmt=json{includes}"
            request = Request(url, headers={
                "User-Agent": "Resonance/0.1 (https://github.com/Bryanuchem/resonance)",
            })
            try:
                with urlopen(request, timeout=20) as response:
                    self.cache[key] = json.load(response)
            except HTTPError as error:
                if error.code != 404:
                    raise
                self.cache[key] = {}
            finally:
                self.save()
        return self.cache[key]

    def save(self):
        self.cache_path.parent.mkdir(parents=True, exist_ok=True)
        temporary = self.cache_path.with_suffix(".tmp")
        temporary.write_text(json.dumps(self.cache), encoding="utf-8")
        temporary.replace(self.cache_path)

    def recording(self, identifier):
        if not identifier:
            return {}
        return {"release_year": release_year(self.lookup("recording", identifier))}

    def album(self, identifier):
        if not identifier:
            return {}
        release = self.lookup("release", identifier, "&inc=release-groups")
        group = release.get("release-group") or {}
        if group.get("primary-type") != "Album":
            return {}
        if not group.get("first-release-date"):
            group = self.lookup("release-group", group["id"])
        return {
            "album_id": group["id"],
            "album_name": group["title"],
            "release_year": release_year(group),
        }
