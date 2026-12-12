from fastapi import APIRouter

from .health import router as health_router
from .kworb import router as kworb_router
from .listening_room import router as listening_room_router
from .music import router as music_router
from .music_universe import router as music_universe_router
from .observatory import router as observatory_router
from .playlist_studio import router as playlist_studio_router
from .spotify import router as spotify_router
from .time_capsule import router as time_capsule_router

router = APIRouter(prefix="/api")
router.include_router(health_router)
router.include_router(kworb_router)
router.include_router(listening_room_router)
router.include_router(music_router)
router.include_router(music_universe_router)
router.include_router(observatory_router)
router.include_router(playlist_studio_router)
router.include_router(spotify_router)
router.include_router(time_capsule_router)
