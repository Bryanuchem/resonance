from typing import Annotated

from fastapi import APIRouter, Cookie, Response

from app.constants.spotify import SESSION_COOKIE
from app.schema.listening_room import ListeningMode, NowPlaying
from app.service.listening_room import demo_now_playing, spotify_now_playing

router = APIRouter(prefix="/listening-room", tags=["Listening Room"])


@router.get("/now-playing", response_model=NowPlaying)
async def now_playing(
    response: Response,
    mode: ListeningMode = "demo",
    session_id: Annotated[str | None, Cookie(alias=SESSION_COOKIE)] = None,
) -> NowPlaying:
    response.headers["Cache-Control"] = "no-store"

    if mode == "demo":
        return demo_now_playing()

    return await spotify_now_playing(session_id)
