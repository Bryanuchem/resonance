from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query

from app.core.settings import settings
from app.schema.observatory import Artist, ObservatoryComparison
from app.service.observatory import compare_artists, search_artists

router = APIRouter(prefix="/observatory", tags=["observatory"])


@router.get("/artists")
def artists(q: Annotated[str, Query(min_length=2, max_length=100)]) -> list[Artist]:
    term = q.strip()
    return search_artists(settings.observatory_dataset, term) if len(term) >= 2 else []


@router.get("/comparison")
def comparison(
    artist: Annotated[list[UUID], Query(max_length=12)] = [],
    start: date | None = None,
    end: date | None = None,
    release_year: Annotated[int | None, Query(ge=1, le=9999)] = None,
) -> ObservatoryComparison:
    if start and end and start > end:
        raise HTTPException(400, "Choose an end date on or after the start date.")
    return compare_artists(
        settings.observatory_dataset, list(dict.fromkeys(artist)), start, end, release_year,
    )
