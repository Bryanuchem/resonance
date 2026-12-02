from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, HTTPException, Response

from app.constants.spotify import SESSION_COOKIE
from app.schema.listening_room import ListeningMode, NowPlaying, PlaybackAction
from app.service.listening_room import (
    PlaybackCommandError,
    control_playback,
    demo_now_playing,
    spotify_now_playing,
)

from .dependencies import require_frontend_origin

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


@router.post(
    "/playback/{action}",
    status_code=204,
    dependencies=[Depends(require_frontend_origin)],
)
async def playback_command(
    action: PlaybackAction,
    session_id: Annotated[str | None, Cookie(alias=SESSION_COOKIE)] = None,
) -> Response:
    try:
        await control_playback(session_id, action)
    except PlaybackCommandError as error:
        headers = {"Cache-Control": "no-store"}
        if error.retry_after is not None:
            headers["Retry-After"] = str(error.retry_after)

        raise HTTPException(
            status_code=error.status_code,
            detail=str(error),
            headers=headers,
        ) from None

    return Response(status_code=204, headers={"Cache-Control": "no-store"})
