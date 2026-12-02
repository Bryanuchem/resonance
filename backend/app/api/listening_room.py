from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, HTTPException, Query, Response

from app.constants.spotify import SESSION_COOKIE
from app.schema.listening_room import (
    ListeningMode, NowPlaying, PlaybackAction, PlaybackCommand, RepeatMode, Track,
)
from app.service.listening_room import (
    PlaybackCommandError,
    control_playback,
    demo_now_playing,
    spotify_now_playing,
    upcoming_track,
)

from .dependencies import require_frontend_origin

router = APIRouter(prefix="/listening-room", tags=["Listening Room"])
SESSION = Annotated[str | None, Cookie(alias=SESSION_COOKIE)]
PLAYBACK_ORIGIN = [Depends(require_frontend_origin)]


@router.get("/now-playing", response_model=NowPlaying)
async def now_playing(
    response: Response,
    mode: ListeningMode = "demo",
    reconcile_resume: bool = False,
    session_id: SESSION = None,
) -> NowPlaying:
    response.headers["Cache-Control"] = "no-store"

    if mode == "demo":
        return demo_now_playing()

    if reconcile_resume:
        return await spotify_now_playing(session_id, reconcile_resume=True)
    return await spotify_now_playing(session_id)


@router.get("/up-next", response_model=Track | None)
async def up_next(response: Response, session_id: SESSION = None) -> Track | None:
    response.headers["Cache-Control"] = "no-store"
    return await upcoming_track(session_id)


@router.post(
    "/playback/seek",
    status_code=204,
    dependencies=PLAYBACK_ORIGIN,
)
async def seek_playback(
    position_ms: Annotated[int, Query(ge=0)],
    session_id: SESSION = None,
) -> Response:
    return await run_playback_command(session_id, "seek", {"position_ms": position_ms})


@router.post(
    "/playback/volume",
    status_code=204,
    dependencies=PLAYBACK_ORIGIN,
)
async def change_volume(
    volume_percent: Annotated[int, Query(ge=0, le=100)],
    session_id: SESSION = None,
) -> Response:
    return await run_playback_command(
        session_id,
        "volume",
        {"volume_percent": volume_percent},
    )


@router.post(
    "/playback/shuffle",
    status_code=204,
    dependencies=PLAYBACK_ORIGIN,
)
async def shuffle_playback(state: bool, session_id: SESSION = None) -> Response:
    return await run_playback_command(session_id, "shuffle", {"state": str(state).lower()})


@router.post("/playback/repeat", status_code=204, dependencies=PLAYBACK_ORIGIN)
async def repeat_playback(state: RepeatMode, session_id: SESSION = None) -> Response:
    return await run_playback_command(session_id, "repeat", {"state": state})


@router.post("/playback/queue", status_code=204, dependencies=PLAYBACK_ORIGIN)
async def add_to_queue(
    uri: Annotated[str, Query(pattern=r"^spotify:track:[A-Za-z0-9]{1,64}$")],
    session_id: SESSION = None,
) -> Response:
    return await run_playback_command(session_id, "queue", {"uri": uri})


@router.post(
    "/playback/{action}",
    status_code=204,
    dependencies=PLAYBACK_ORIGIN,
)
async def playback_command(
    action: PlaybackAction,
    session_id: SESSION = None,
) -> Response:
    return await run_playback_command(session_id, action)


async def run_playback_command(
    session_id: str | None,
    action: PlaybackCommand,
    params: dict[str, int | str] | None = None,
) -> Response:
    try:
        await control_playback(session_id, action, params)
    except PlaybackCommandError as error:
        raise playback_http_error(error) from None

    return Response(status_code=204, headers={"Cache-Control": "no-store"})


def playback_http_error(error: PlaybackCommandError) -> HTTPException:
    headers = {"Cache-Control": "no-store"}
    if error.retry_after is not None:
        headers["Retry-After"] = str(error.retry_after)

    return HTTPException(
        status_code=error.status_code,
        detail=str(error),
        headers=headers,
    )
