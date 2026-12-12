from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query

from app.schema.music_universe import Artist, Discography, Editions, RecordingCredits
from app.service import music_universe

router = APIRouter(prefix="/music-universe", tags=["Music Universe"])
Offset = Annotated[int, Query(ge=0)]


def _request(operation, *args):
    try:
        return operation(*args)
    except music_universe.MusicBrainzError as error:
        raise HTTPException(503, str(error)) from error
    except (KeyError, TypeError, ValueError) as error:
        raise HTTPException(502, "MusicBrainz returned incomplete data. Try again later.") from error


@router.get("/artists")
def artists(q: Annotated[str, Query(min_length=1, max_length=100)]) -> list[Artist]:
    return _request(music_universe.search_artists, q.strip()) if q.strip() else []


@router.get("/artists/{artist_id}")
def artist(artist_id: UUID, offset: Offset = 0) -> Discography:
    return _request(music_universe.discography, artist_id, offset)


@router.get("/release-groups/{group_id}")
def editions(group_id: UUID, offset: Offset = 0) -> Editions:
    return _request(music_universe.editions, group_id, offset)


@router.get("/recordings/{recording_id}/credits")
def credits(recording_id: UUID) -> RecordingCredits:
    return _request(music_universe.recording_credits, recording_id)
