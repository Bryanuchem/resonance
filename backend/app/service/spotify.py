import base64
import hashlib
import math
import secrets
import time
from asyncio import Lock
from dataclasses import dataclass, field
from urllib.parse import urlencode

import httpx
from pydantic import ValidationError

from app.constants.spotify import (
    SESSION_TTL_SECONDS,
    SPOTIFY_AUTHORIZE_URL,
    SPOTIFY_CONTROL_SCOPE,
    SPOTIFY_LIBRARY_READ,
    SPOTIFY_LIBRARY_WRITE,
    SPOTIFY_PLAYLIST_READ,
    SPOTIFY_PLAYLIST_WRITE,
    SPOTIFY_RECENT_READ,
    SPOTIFY_PLAYBACK_STATE_SCOPE,
    SPOTIFY_READ_SCOPE,
    SPOTIFY_TOKEN_URL,
    STATE_TTL_SECONDS,
)
from app.core import spotify_session_store
from app.core.settings import settings
from app.schema.spotify import SpotifyToken


class SpotifyUnavailable(Exception):
    pass


class SpotifyDisconnected(Exception):
    pass


@dataclass
class LoginAttempt:
    verifier: str
    expires_at: float


@dataclass
class SpotifySession:
    token: SpotifyToken
    expires_at: float
    token_expires_at: float
    refresh_lock: Lock = field(default_factory=Lock)


login_attempts: dict[str, LoginAttempt] = {}
sessions: dict[str, SpotifySession] = {}
rate_limit_until = 0.0


def get_retry_after(response: httpx.Response) -> int:
    try:
        return max(1, int(response.headers.get("Retry-After", "30")))
    except ValueError:
        return 30


def begin_login(
    previous_state: str | None,
    controls: bool = False,
    library: bool = False,
) -> tuple[str, str]:
    now = time.monotonic()

    for state, attempt in list(login_attempts.items()):
        if state == previous_state or attempt.expires_at <= now:
            del login_attempts[state]

    state = secrets.token_urlsafe(32)
    verifier = secrets.token_urlsafe(64)
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    challenge = base64.urlsafe_b64encode(digest).decode("ascii").rstrip("=")
    login_attempts[state] = LoginAttempt(verifier, now + STATE_TTL_SECONDS)

    scopes = [SPOTIFY_READ_SCOPE]
    if controls:
        scopes.extend([SPOTIFY_CONTROL_SCOPE, SPOTIFY_PLAYBACK_STATE_SCOPE])
    if library:
        scopes.extend([
            SPOTIFY_LIBRARY_READ,
            SPOTIFY_LIBRARY_WRITE,
            SPOTIFY_PLAYLIST_READ,
            SPOTIFY_PLAYLIST_WRITE,
            SPOTIFY_RECENT_READ,
        ])

    params = urlencode({
        "client_id": settings.spotify_client_id,
        "response_type": "code",
        "redirect_uri": settings.spotify_redirect_uri,
        "scope": " ".join(scopes),
        "state": state,
        "code_challenge_method": "S256",
        "code_challenge": challenge,
    })

    return state, f"{SPOTIFY_AUTHORIZE_URL}?{params}"


def take_verifier(state: str | None, cookie_state: str | None) -> str | None:
    if not state or not cookie_state:
        return None

    if not secrets.compare_digest(state.encode(), cookie_state.encode()):
        return None

    attempt = login_attempts.pop(state, None)
    if attempt is None or attempt.expires_at <= time.monotonic():
        return None

    return attempt.verifier


async def request_token(fields: dict[str, str]) -> SpotifyToken:
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.post(
                SPOTIFY_TOKEN_URL,
                data={"client_id": settings.spotify_client_id, **fields},
            )

        if response.status_code == 400 and response.json().get("error") == "invalid_grant":
            raise SpotifyDisconnected

        response.raise_for_status()
        return SpotifyToken.model_validate(response.json())
    except (httpx.HTTPError, ValueError, AttributeError, ValidationError):
        raise SpotifyUnavailable from None


async def finish_login(code: str, verifier: str, previous_id: str | None) -> str:
    token = await request_token({
        "grant_type": "authorization_code",
        "code": code,
        "redirect_uri": settings.spotify_redirect_uri,
        "code_verifier": verifier,
    })

    now = time.monotonic()
    disconnect(previous_id)
    for session_id, session in list(sessions.items()):
        if session.expires_at <= now:
            disconnect(session_id)

    session_id = secrets.token_urlsafe(32)
    session = SpotifySession(
        token=token,
        expires_at=now + SESSION_TTL_SECONDS,
        token_expires_at=now + token.expires_in,
    )
    sessions[session_id] = session
    persist_session(session_id, session)

    return session_id


def persist_session(session_id: str, session: SpotifySession) -> None:
    epoch_offset = time.time() - time.monotonic()
    spotify_session_store.save(
        settings.spotify_client_id,
        spotify_session_store.StoredSession(
            session_id=session_id,
            token=session.token,
            expires_at=session.expires_at + epoch_offset,
            token_expires_at=session.token_expires_at + epoch_offset,
        ),
    )


def get_session(session_id: str | None) -> SpotifySession | None:
    if not session_id:
        return None

    session = sessions.get(session_id)
    if session is None:
        saved = spotify_session_store.load(settings.spotify_client_id)
        if saved is None or not secrets.compare_digest(
            saved.session_id.encode(), session_id.encode(),
        ):
            return None

        epoch_offset = time.time() - time.monotonic()
        session = SpotifySession(
            token=saved.token,
            expires_at=saved.expires_at - epoch_offset,
            token_expires_at=saved.token_expires_at - epoch_offset,
        )
        sessions[session_id] = session

    if session is not None and session.expires_at <= time.monotonic():
        disconnect(session_id)
        return None

    return session


def disconnect(session_id: str | None) -> None:
    if session_id:
        sessions.pop(session_id, None)
        spotify_session_store.remove(settings.spotify_client_id, session_id)


def has_scope(session_id: str | None, scope: str) -> bool:
    session = get_session(session_id)
    return bool(session and scope in (session.token.scope or "").split())


def can_control_playback(session_id: str | None) -> bool:
    return has_scope(session_id, SPOTIFY_CONTROL_SCOPE)


def can_read_playback_state(session_id: str | None) -> bool:
    return has_scope(session_id, SPOTIFY_PLAYBACK_STATE_SCOPE)


async def spotify_request(
    session_id: str | None,
    method: str,
    url: str,
    *,
    body: dict | None = None,
) -> httpx.Response:
    global rate_limit_until
    remaining = math.ceil(rate_limit_until - time.monotonic())
    if remaining > 0:
        return httpx.Response(429, headers={"Retry-After": str(remaining)})

    access_token = await get_access_token(session_id)

    async with httpx.AsyncClient(timeout=10) as client:
        response = await client.request(
            method,
            url,
            headers={"Authorization": f"Bearer {access_token}"},
            json=body,
        )
        if response.status_code == 401:
            access_token = await get_access_token(session_id, rejected_token=access_token)
            response = await client.request(
                method,
                url,
                headers={"Authorization": f"Bearer {access_token}"},
                json=body,
            )

    if response.status_code == 401:
        disconnect(session_id)
        raise SpotifyDisconnected

    if response.status_code == 429:
        rate_limit_until = max(
            rate_limit_until,
            time.monotonic() + get_retry_after(response),
        )

    return response


async def get_access_token(
    session_id: str | None,
    rejected_token: str | None = None,
) -> str:
    session = get_session(session_id)
    if session is None:
        raise SpotifyDisconnected

    async with session.refresh_lock:
        if get_session(session_id) is not session:
            raise SpotifyDisconnected

        current_token = session.token.access_token
        if (
            current_token != rejected_token
            and session.token_expires_at > time.monotonic() + 30
        ):
            return current_token

        refresh_token = session.token.refresh_token
        if not refresh_token:
            disconnect(session_id)
            raise SpotifyDisconnected

        try:
            token = await request_token({
                "grant_type": "refresh_token",
                "refresh_token": refresh_token,
            })
        except SpotifyDisconnected:
            disconnect(session_id)
            raise

        if get_session(session_id) is not session:
            raise SpotifyDisconnected

        session.token = token.model_copy(
            update={
                "refresh_token": token.refresh_token or refresh_token,
                "scope": token.scope if token.scope is not None else session.token.scope,
            },
        )
        session.token_expires_at = time.monotonic() + token.expires_in
        saved = spotify_session_store.load(settings.spotify_client_id)
        if session_id and saved and saved.session_id == session_id:
            persist_session(session_id, session)
        return token.access_token
