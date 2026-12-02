from typing import Annotated

from fastapi import APIRouter, Cookie, HTTPException, Request, Response
from fastapi.responses import RedirectResponse

from app.constants.spotify import (
    SESSION_COOKIE,
    SESSION_TTL_SECONDS,
    STATE_COOKIE,
    STATE_TTL_SECONDS,
)
from app.core.settings import settings
from app.schema.spotify import SpotifyStatus
from app.service.spotify import (
    SpotifyDisconnected,
    SpotifyUnavailable,
    begin_login,
    disconnect,
    finish_login,
    get_session,
    take_verifier,
)

router = APIRouter(prefix="/auth/spotify", tags=["Spotify"])
SESSION = Annotated[str | None, Cookie(alias=SESSION_COOKIE)]
STATE = Annotated[str | None, Cookie(alias=STATE_COOKIE)]


@router.get("/status", response_model=SpotifyStatus)
async def spotify_status(response: Response, session_id: SESSION = None) -> SpotifyStatus:
    response.headers["Cache-Control"] = "no-store"
    return SpotifyStatus(
        configured=bool(settings.spotify_client_id),
        connected=get_session(session_id) is not None,
    )


@router.get("/login")
async def spotify_login(state_cookie: STATE = None) -> RedirectResponse:
    if not settings.spotify_client_id:
        raise HTTPException(status_code=503, detail="Spotify is not configured.")

    state, authorization_url = begin_login(state_cookie)
    response = RedirectResponse(authorization_url, headers={"Cache-Control": "no-store"})
    response.set_cookie(
        STATE_COOKIE,
        state,
        max_age=STATE_TTL_SECONDS,
        httponly=True,
        samesite="lax",
    )
    return response


@router.get("/callback")
async def spotify_callback(
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
    state_cookie: STATE = None,
    session_id: SESSION = None,
) -> RedirectResponse:
    verifier = take_verifier(state, state_cookie)
    new_session = None

    if settings.spotify_client_id and code and verifier and not error:
        try:
            new_session = await finish_login(code, verifier, session_id)
        except (SpotifyDisconnected, SpotifyUnavailable):
            pass

    result = "connected" if new_session else "error"
    response = RedirectResponse(
        f"{settings.frontend_origin}/?spotify={result}",
        headers={"Cache-Control": "no-store", "Referrer-Policy": "no-referrer"},
    )
    response.delete_cookie(STATE_COOKIE)
    if new_session:
        response.set_cookie(
            SESSION_COOKIE,
            new_session,
            max_age=SESSION_TTL_SECONDS,
            httponly=True,
            samesite="lax",
        )

    return response


@router.post("/logout", status_code=204)
async def spotify_logout(request: Request, session_id: SESSION = None) -> Response:
    origin = request.headers.get("origin")
    if origin and origin != settings.frontend_origin:
        raise HTTPException(status_code=403, detail="Origin is not allowed.")

    disconnect(session_id)
    response = Response(status_code=204, headers={"Cache-Control": "no-store"})
    response.delete_cookie(SESSION_COOKIE)
    return response
