from datetime import date
from typing import Annotated, Literal

import httpx
from fastapi import APIRouter, HTTPException, Query

from app.schema.kworb import KworbArtist, KworbComparison
from app.service import kworb

router = APIRouter(prefix="/observatory/kworb", tags=["Observatory"])


@router.get("/artists")
def artists(q: Annotated[str, Query(min_length=2, max_length=100)]) -> list[KworbArtist]:
    try:
        return kworb.search_artists(q) if len(q.strip()) >= 2 else []
    except (httpx.HTTPError, kworb.KworbUnavailable) as error:
        raise HTTPException(502, "Kworb artist search is temporarily unavailable.") from error


@router.get("/comparison")
def comparison(
    artist: Annotated[list[str], Query(min_length=1, max_length=6)],
    view: Literal["snapshot", "chart"] = "snapshot",
    market: Literal["Global", "NG", "US", "GB", "CA", "ZA", "FR", "DE"] = "Global",
    frequency: Literal["weekly", "daily"] = "weekly",
    start: date | None = None,
    end: date | None = None,
    release_year: Annotated[int | None, Query(ge=2017, le=date.today().year)] = None,
) -> KworbComparison:
    if view == "chart" and (not start or not end or start > end):
        raise HTTPException(400, "Choose a valid chart start and end date.")
    if view == "snapshot" and (start or end):
        raise HTTPException(400, "Catalogue snapshots have no historical date range.")
    if view == "chart" and release_year:
        raise HTTPException(400, "Release year is available in the catalogue snapshot.")
    try:
        index = kworb.artist_index()
        selected = [index[identifier] for identifier in dict.fromkeys(artist) if identifier in index]
        if view == "chart":
            results = [kworb.chart_history(item, market, start, end, frequency) for item in selected]
        else:
            results = [kworb.snapshot(item, release_year) for item in selected]
    except kworb.KworbUnavailable as error:
        raise HTTPException(502, str(error)) from error
    except httpx.HTTPError as error:
        raise HTTPException(502, "Kworb is temporarily unavailable. Try again shortly.") from error
    return KworbComparison(artists=results)
