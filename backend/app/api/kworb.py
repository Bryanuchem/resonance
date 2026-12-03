from datetime import date
from typing import Annotated, Literal

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Request

from app.constants.spotify import SESSION_COOKIE
from app.core.settings import settings
from app.schema.kworb import KworbArtist, KworbComparison
from app.service import kworb, observatory_demo, spotify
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
def song_artists(track: Annotated[str, Query(pattern=rf"^{kworb.ID_PATTERN}$")]) -> list[str]:
    if not settings.observatory_live_providers:
        return observatory_demo.credits(track)
    try:
        return kworb.song_artists(track)
    except (httpx.HTTPError, kworb.KworbUnavailable) as error:
        raise HTTPException(502, "Song credits are temporarily unavailable.") from error


@router.get("/artists")
def artists(
    q: Annotated[str, Query(min_length=2, max_length=100)],
    view: Literal["snapshot", "history"] = "snapshot",
) -> list[KworbArtist]:
    term = q.strip().casefold()
    if len(term) < 2:
        return []
    if view == "history":
        try:
            index = history_artist_index() if has_history_file() else observatory_demo.ARTISTS
            return [artist for artist in index.values() if term in artist.name.casefold()][:20]
        except (OSError, TypeError, ValueError, AttributeError) as error:
            raise HTTPException(422, "Check the format of the historical stream CSV.") from error
    if not settings.observatory_live_providers:
        return [artist for artist in observatory_demo.ARTISTS.values() if term in artist.name.casefold()]
    try:
        return kworb.search_artists(q)
    except (httpx.HTTPError, kworb.KworbUnavailable) as error:
        raise HTTPException(502, "Kworb artist search is temporarily unavailable.") from error


@router.get("/comparison")
def comparison(
    artist: Annotated[list[str], Query(min_length=1, max_length=6)],
    view: Literal["snapshot", "chart", "history"] = "snapshot",
    market: Literal["Global", "NG", "US", "GB", "CA", "ZA", "FR", "DE"] = "Global",
    frequency: Literal["weekly", "daily"] = "weekly",
    start: date | None = None,
    end: date | None = None,
    release_year: Annotated[int | None, Query(ge=2017, le=date.today().year)] = None,
    token: Annotated[str | None, Depends(release_metadata_token)] = None,
) -> KworbComparison:
    if view != "snapshot" and (not start or not end or start > end):
        raise HTTPException(400, "Choose a valid start and end date.")
    if view == "snapshot" and (start or end):
        raise HTTPException(400, "Catalogue snapshots have no historical date range.")
    if view == "chart" and release_year:
        raise HTTPException(400, "Release year is available for snapshots and imported stream history.")
    if view == "chart" and not settings.observatory_live_providers:
        raise HTTPException(403, "Live chart history requires authorized provider access.")
    fictional_history = view == "history" and not has_history_file()
    try:
        if view == "history":
            try:
                index = observatory_demo.ARTISTS if fictional_history else history_artist_index()
            except (OSError, TypeError, ValueError, AttributeError) as error:
                raise HTTPException(422, "Check the format of the historical stream CSV.") from error
        else:
            index = kworb.artist_index() if settings.observatory_live_providers else observatory_demo.ARTISTS
        selected = [index[identifier] for identifier in dict.fromkeys(artist) if identifier in index]
        if view == "snapshot" and not settings.observatory_live_providers:
            return KworbComparison(
                artists=[observatory_demo.snapshot(item, release_year) for item in selected],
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
                results = historical_streams(selected, start, end, release_year, rows=rows)
            except (OSError, TypeError, ValueError, AttributeError) as error:
                raise HTTPException(422, "Check the format of the historical stream CSV.") from error
            if results is None:
                raise HTTPException(404, "Add a dated stream export to data/observatory-stream-history.csv.")
            if fictional_history:
                return KworbComparison(artists=results, source="fictional")
        else:
            results = [
                kworb.snapshot(item, release_year, index_releases=True, token=token)
                for item in selected
            ]
            indexing = any(result.release_indexing for result in results)
    except kworb.KworbUnavailable as error:
        raise HTTPException(502, str(error)) from error
    except httpx.HTTPError as error:
        raise HTTPException(502, "Kworb is temporarily unavailable. Try again shortly.") from error
    return KworbComparison(artists=results, indexing=indexing, source="local" if view == "history" else "kworb")
