import math
import re
import time
from datetime import date
from typing import Annotated, Literal
from urllib.parse import urlsplit

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from starlette.concurrency import run_in_threadpool

from app.constants.spotify import SESSION_COOKIE
from app.core.settings import settings
from app.schema.kworb import KworbArtist, KworbComparison
from app.service import kworb, observatory_demo, spotify
from app.service.listening_room import PlaybackCommandError
from app.service.music import music_request
from app.service.stream_history import has_history_file, historical_streams, history_artist_index

router = APIRouter(prefix="/observatory/kworb", tags=["Observatory"])


async def release_metadata_token(request: Request) -> str | None:
    session_id = request.cookies.get(SESSION_COOKIE)
    if not settings.observatory_live_providers or not session_id:
        return None
    if request.query_params.get("view", "snapshot") != "snapshot":
        return None
    try:
        return await spotify.get_access_token(session_id)
    except (spotify.SpotifyDisconnected, spotify.SpotifyUnavailable, httpx.HTTPError):
        return None


@router.get("/song-artists")
async def song_artists(
    request: Request,
    track: Annotated[str, Query(pattern=rf"^{kworb.ID_PATTERN}$")],
) -> list[str]:
    if not settings.observatory_live_providers or re.fullmatch(r"Demo\d{18}", track):
        return observatory_demo.credits(track)
    try:
        artists = await run_in_threadpool(kworb.song_artists, track)
    except (httpx.HTTPError, kworb.KworbUnavailable):
        artists = []
    if artists:
        return artists

    session_id = request.cookies.get(SESSION_COOKIE)
    if not session_id or kworb.spotify_release_index.retry_at(kworb.DATA_DIRECTORY):
        return []
    try:
        recording = await music_request(session_id, "GET", f"/tracks/{track}")
    except PlaybackCommandError:
        return []
    return [artist["name"] for artist in (recording or {}).get("artists", []) if artist.get("name")]


@router.get("/sources")
def sources():
    return {
        "snapshot": "kworb" if settings.observatory_live_providers else "fictional",
        "history": "local" if has_history_file() else "fictional",
        "examples": list(observatory_demo.ARTISTS.values()),
    }


def spotify_artist_id(query: str) -> str | None:
    if "://" not in query and not query.startswith("spotify:"):
        return None
    url = urlsplit(query)
    if url.scheme == "https" and url.hostname == "open.spotify.com":
        match = re.fullmatch(rf"/(?:intl-[\w-]+/)?artist/({kworb.ID_PATTERN})/?", url.path)
    elif url.scheme == "spotify":
        match = re.fullmatch(rf"artist:({kworb.ID_PATTERN})", url.path)
    else:
        match = None
    if not match:
        raise ValueError("Invalid Spotify artist link")
    return match[1]


async def search_live_artists(q: str, session_id: str | None) -> list[KworbArtist]:
    try:
        identifier = spotify_artist_id(q)
        if identifier:
            match = await run_in_threadpool(kworb.catalogue_artist, identifier)
            return [match] if match else []
        matches = await run_in_threadpool(kworb.search_artists, q)
    except (httpx.HTTPError, kworb.KworbUnavailable) as error:
        raise HTTPException(502, "Kworb artist search is temporarily unavailable.") from error
    except ValueError as error:
        raise HTTPException(400, "Enter an artist name or a valid Spotify artist link.") from error

    if matches:
        return matches
    if not session_id:
        raise HTTPException(
            401,
            "Try the full artist name or paste a Spotify artist link. Connect Spotify for broader search.",
        )
    retry_at = kworb.spotify_release_index.retry_at(kworb.DATA_DIRECTORY)
    if retry_at:
        delay = max(1, math.ceil(retry_at - time.time()))
        raise HTTPException(
            429,
            "Spotify search is paused. Try the full name or paste a Spotify artist link.",
            headers={"Retry-After": str(delay)},
        )
    try:
        response = await music_request(
            session_id, "GET", "/search", params={"q": q, "type": "artist", "limit": 5},
        )
    except PlaybackCommandError as error:
        detail = f"{error} Try the full name or paste a Spotify artist link."
        headers = {"Retry-After": str(error.retry_after)} if error.retry_after is not None else None
        raise HTTPException(error.status_code, detail, headers=headers) from error

    artists = response.get("artists") if isinstance(response, dict) else None
    items = artists.get("items") if isinstance(artists, dict) else None
    if not isinstance(items, list):
        raise HTTPException(502, "Spotify did not return artist matches. Try again shortly.")

    results = []
    failed = False
    seen = set()
    for item in items[:5]:
        identifier = item.get("id") if isinstance(item, dict) else None
        if not isinstance(identifier, str) or not re.fullmatch(kworb.ID_PATTERN, identifier):
            continue
        if identifier in seen:
            continue
        seen.add(identifier)
        try:
            match = await run_in_threadpool(kworb.catalogue_artist, identifier)
        except (httpx.HTTPError, kworb.KworbUnavailable):
            failed = True
            continue
        if match is not None:
            results.append(match)
    if failed and not results:
        raise HTTPException(502, "Could not verify Spotify matches against Kworb. Try again shortly.")
    return results


@router.get("/artists")
async def artists(
    request: Request,
    q: Annotated[str, Query(min_length=2, max_length=512)],
    view: Literal["snapshot", "history"] = "snapshot",
) -> list[KworbArtist]:
    query = q.strip()
    if len(query) < 2:
        return []
    if len(query) > 100 and "://" not in query:
        raise HTTPException(400, "Enter an artist name up to 100 characters or a Spotify artist link.")
    if view == "snapshot" and settings.observatory_live_providers:
        return await search_live_artists(query, request.cookies.get(SESSION_COOKIE))

    index = observatory_demo.ARTISTS
    if view == "history" and has_history_file():
        try:
            index = await run_in_threadpool(history_artist_index)
        except (OSError, TypeError, ValueError, AttributeError) as error:
            raise HTTPException(422, "Check the format of the historical stream CSV.") from error
    term = query.casefold()
    return [artist for artist in index.values() if term in artist.name.casefold()][:20]


@router.get("/comparison")
def comparison(
    artist: Annotated[list[str], Query(min_length=1, max_length=6)],
    view: Literal["snapshot", "chart", "history"] = "snapshot",
    market: Literal["Global", "NG", "US", "GB", "CA", "ZA", "FR", "DE"] = "Global",
    frequency: Literal["weekly", "daily"] = "weekly",
    start: date | None = None,
    end: date | None = None,
    release_year: Annotated[int | None, Query(ge=2017, le=date.today().year)] = None,
    sort_by: Literal["cumulative", "daily"] = "cumulative",
    song_limit: Literal["5", "10", "15", "50", "100", "all"] = "10",
    token: Annotated[str | None, Depends(release_metadata_token)] = None,
) -> KworbComparison:
    if view != "snapshot" and (not start or not end or start > end):
        raise HTTPException(400, "Choose a valid start and end date.")
    if view != "snapshot" and sort_by == "daily":
        raise HTTPException(400, "Daily stream rankings are available for catalogue snapshots.")
    if view == "snapshot" and (start or end):
        raise HTTPException(400, "Catalogue snapshots have no historical date range.")
    if view == "chart" and release_year:
        raise HTTPException(400, "Release year is available for snapshots and imported stream history.")
    if view == "chart" and not settings.observatory_live_providers:
        raise HTTPException(403, "Live chart history requires authorized provider access.")
    fictional_history = view == "history" and not has_history_file()
    limit = None if song_limit == "all" else int(song_limit)
    try:
        if view == "history":
            try:
                index = observatory_demo.ARTISTS if fictional_history else history_artist_index()
            except (OSError, TypeError, ValueError, AttributeError) as error:
                raise HTTPException(422, "Check the format of the historical stream CSV.") from error
        else:
            index = kworb.artist_index() if settings.observatory_live_providers else observatory_demo.ARTISTS
        selected = []
        for identifier in dict.fromkeys(artist):
            match = index.get(identifier)
            if match is None and view != "history" and settings.observatory_live_providers:
                match = kworb.catalogue_artist(identifier)
            if match is not None:
                selected.append(match)
        if view == "snapshot" and not settings.observatory_live_providers:
            return KworbComparison(
                artists=observatory_demo.catalogue(selected, release_year, sort_by=sort_by, song_limit=limit),
                source="fictional",
            )
        indexing = False
        if view == "chart":
            histories = [kworb.chart_history(item, market, start, end, frequency) for item in selected]
            results = [result for result, _ in histories]
            indexing = any(active for _, active in histories)
        elif view == "history":
            rows = observatory_demo.history_rows(selected, start, end) if fictional_history else None
            try:
                results = historical_streams(selected, start, end, release_year, rows=rows, song_limit=limit)
            except (OSError, TypeError, ValueError, AttributeError) as error:
                raise HTTPException(422, "Check the format of the historical stream CSV.") from error
            if results is None:
                raise HTTPException(404, "Add a dated stream export to data/observatory-stream-history.csv.")
            if fictional_history:
                return KworbComparison(artists=results, source="fictional")
        else:
            results = [
                kworb.snapshot(
                    item, release_year, index_releases=True, token=token, sort_by=sort_by, song_limit=limit,
                )
                for item in selected
            ]
            indexing = any(result.release_indexing for result in results)
    except kworb.KworbUnavailable as error:
        raise HTTPException(502, str(error)) from error
    except httpx.HTTPError as error:
        raise HTTPException(502, "Kworb is temporarily unavailable. Try again shortly.") from error
    return KworbComparison(artists=results, indexing=indexing, source="local" if view == "history" else "kworb")
