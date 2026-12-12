from typing import Annotated

from fastapi import APIRouter, Query

from app.schema.playlist_studio import PlaylistPage, PrivatePlaylist, PublishedPlaylist
from app.service.playlist_studio import playlist_page, publish_playlist

from .music import MUTATION, SESSION, MusicRoute

router = APIRouter(tags=["Playlist Studio"], route_class=MusicRoute)


@router.get("/listening-room/music/playlist")
async def read_playlist(
    uri: Annotated[str, Query(pattern=r"^spotify:playlist:[A-Za-z0-9]{22}$")],
    offset: Annotated[int, Query(ge=0, le=10000)] = 0,
    session_id: SESSION = None,
) -> PlaylistPage:
    return await playlist_page(session_id, uri, offset)


@router.post("/playlist-studio/publish", dependencies=MUTATION, status_code=201)
async def create_private_copy(
    draft: PrivatePlaylist,
    session_id: SESSION = None,
) -> PublishedPlaylist:
    return await publish_playlist(session_id, draft)
