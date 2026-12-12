from functools import lru_cache
from threading import Lock
from time import monotonic, sleep
from uuid import UUID

import httpx

from app.schema.music_universe import (
    Artist,
    CreditSource,
    Discography,
    Edition,
    Editions,
    Recording,
    RecordingCredits,
    Relationship,
    ReleaseGroup,
)

USER_AGENT = "Resonance/0.1 ( https://github.com/Bryanuchem/resonance )"
_request_lock = Lock()
_next_request = 0.0


class MusicBrainzError(Exception):
    pass


@lru_cache(maxsize=64)
def _fetch(path: str, **params) -> dict:
    """Keep a small session cache and pace uncached requests across all routes."""
    global _next_request

    with _request_lock:
        sleep(max(0, _next_request - monotonic()))
        try:
            response = httpx.get(
                f"https://musicbrainz.org/ws/2/{path}",
                params={**params, "fmt": "json"},
                headers={"User-Agent": USER_AGENT},
                timeout=10,
            )
            if response.status_code in (429, 503):
                raise MusicBrainzError("MusicBrainz is busy. Try again in a minute.")
            if response.status_code == 404:
                raise MusicBrainzError("This entry is no longer available on MusicBrainz.")
            response.raise_for_status()
            data = response.json()
            if not isinstance(data, dict):
                raise ValueError()
            return data
        except (httpx.HTTPError, ValueError) as error:
            raise MusicBrainzError("Could not reach MusicBrainz. Try again or open the demo.") from error
        finally:
            _next_request = monotonic() + 1.1


def _artist(data: dict) -> Artist:
    fields = [data.get(key) for key in ("disambiguation", "type", "country")]
    return Artist(
        id=data["id"],
        name=data["name"],
        description=" · ".join(filter(None, fields)),
    )


def _credits(item: dict) -> list[Artist]:
    return [_artist(credit["artist"]) for credit in item.get("artist-credit", [])]


def search_artists(name: str) -> list[Artist]:
    escaped = name.replace("\\", "\\\\").replace('"', '\\"')
    result = _fetch("artist", query=f'artist:"{escaped}"', limit=12)
    return [_artist(row) for row in result["artists"]]


def discography(artist_id: UUID, offset: int) -> Discography:
    data = _fetch(f"artist/{artist_id}", inc="artist-rels")
    artist = _artist(data)
    groups = _fetch("release-group", artist=artist.id, inc="artist-credits", limit=100, offset=offset)
    return Discography(
        artist=artist,
        relationships=[
            Relationship(artist=_artist(row["artist"]), label=row["type"])
            for row in data.get("relations", [])
            if row.get("artist")
        ],
        groups=[
            ReleaseGroup(
                id=group["id"],
                title=group["title"],
                kind=group.get("primary-type") or "Other",
                date=group.get("first-release-date") or "",
                artists=_credits(group),
            )
            for group in groups["release-groups"]
        ],
        total=groups["release-group-count"],
    )


def _edition(release: dict) -> Edition:
    recordings = []
    for medium in release.get("media", []):
        for track in medium.get("tracks", []):
            recording = track.get("recording")
            if recording:
                recordings.append(Recording(
                    id=recording["id"],
                    title=recording["title"],
                    artists=_credits(track) or _credits(recording),
                ))
    return Edition(
        id=release["id"],
        title=release["title"],
        date=release.get("date") or "",
        country=release.get("country") or "",
        labels=[
            item["label"]["name"]
            for item in release.get("label-info", [])
            if item.get("label")
        ],
        recordings=recordings,
    )


def editions(group_id: UUID, offset: int) -> Editions:
    data = _fetch(
        "release",
        **{"release-group": group_id},
        inc="recordings+artist-credits+labels",
        limit=5,
        offset=offset,
    )
    return Editions(
        releases=[_edition(row) for row in data["releases"]],
        total=data["release-count"],
    )


def _credit_source(entity: dict) -> CreditSource:
    credits = []
    for relation in entity.get("relations", []):
        if not relation.get("artist"):
            continue
        role = relation["type"]
        attributes = ", ".join(relation.get("attributes", []))
        if attributes:
            role = f"{role} ({attributes})"
        credits.append(Relationship(artist=_artist(relation["artist"]), label=role))
    return CreditSource(id=entity["id"], title=entity["title"], credits=credits)


def recording_credits(recording_id: UUID) -> RecordingCredits:
    data = _fetch(
        f"recording/{recording_id}",
        inc="artist-rels+work-rels+work-level-rels",
    )
    works = {}
    for relation in data.get("relations", []):
        work = relation.get("work")
        if work and relation["type"] == "performance":
            works[work["id"]] = _credit_source(work)
    return RecordingCredits(recording=_credit_source(data), works=list(works.values()))
