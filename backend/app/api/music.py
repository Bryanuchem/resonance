from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, Query, Response
from fastapi.routing import APIRoute

from app.constants.spotify import SESSION_COOKIE
from app.schema.listening_room import PlaybackDevice
from app.schema.music import DeviceTransfer, MusicItem, MusicPage, MusicSelection, MusicSequence, MusicSource, SearchKind
from app.service import music
from app.service.listening_room import PlaybackCommandError

from .dependencies import require_frontend_origin
from .listening_room import playback_http_error

SESSION = Annotated[str | None, Cookie(alias=SESSION_COOKIE)]
TRACK_URI = Annotated[str, Query(pattern=r"^spotify:track:[A-Za-z0-9]{1,64}$")]
MUTATION = [Depends(require_frontend_origin)]


class MusicRoute(APIRoute):
    def get_route_handler(self):
        handler = super().get_route_handler()

        async def wrapped(request):
            try:
                response = await handler(request)
            except PlaybackCommandError as error:
                raise playback_http_error(error) from None

            response.headers["Cache-Control"] = "no-store"
            return response

        return wrapped


router = APIRouter(prefix="/listening-room", tags=["Listening Room"], route_class=MusicRoute)


@router.get("/music", response_model=MusicPage)
async def browse_music(
    source: MusicSource = "search",
    kind: SearchKind = "track",
    q: Annotated[str, Query(max_length=200)] = "",
    offset: Annotated[int, Query(ge=0, le=1000)] = 0,
    cursor: Annotated[str | None, Query(pattern=r"^\d{1,20}$")] = None,
    session_id: SESSION = None,
) -> MusicPage:
    return await music.browse_music(session_id, source, kind, q.strip(), offset, cursor)


@router.get("/devices", response_model=list[PlaybackDevice])
async def list_devices(session_id: SESSION = None) -> list[PlaybackDevice]:
    return await music.devices(session_id)


@router.post("/devices/transfer", status_code=204, dependencies=MUTATION)
async def transfer_device(selection: DeviceTransfer, session_id: SESSION = None) -> Response:
    await music.transfer(session_id, selection.device_id)
    return Response(status_code=204)


@router.get("/queue", response_model=list[MusicItem])
async def list_queue(session_id: SESSION = None) -> list[MusicItem]:
    return await music.queue(session_id)


@router.post("/music/play", status_code=204, dependencies=MUTATION)
async def play_music(selection: MusicSelection, session_id: SESSION = None) -> Response:
    await music.play_music(session_id, selection.uri, selection.device_id)
    return Response(status_code=204)


@router.get("/music/saved")
async def saved_track(uri: TRACK_URI, session_id: SESSION = None) -> dict[str, bool]:
    return {"saved": await music.is_saved(session_id, uri)}


@router.post("/music/saved", status_code=204, dependencies=MUTATION)
async def save_track(uri: TRACK_URI, saved: bool, session_id: SESSION = None) -> Response:
    await music.set_saved(session_id, uri, saved)
    return Response(status_code=204)


@router.post("/music/play-sequence", status_code=204, dependencies=MUTATION)
async def play_sequence(selection: MusicSequence, session_id: SESSION = None) -> Response:
    await music.play_sequence(session_id, selection.uris)
    return Response(status_code=204)
