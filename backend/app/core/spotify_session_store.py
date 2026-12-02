import time

import keyring
from keyring.errors import KeyringError
from pydantic import BaseModel, ValidationError

from app.schema.spotify import SpotifyToken

SERVICE = "Resonance Spotify"


class StoredSession(BaseModel):
    session_id: str
    token: SpotifyToken
    expires_at: float
    token_expires_at: float


def load(client_id: str) -> StoredSession | None:
    if not client_id:
        return None

    try:
        value = keyring.get_password(SERVICE, client_id)
        if value:
            session = StoredSession.model_validate_json(value)
            if session.expires_at > time.time():
                return session

            keyring.delete_password(SERVICE, client_id)
    except (KeyringError, OSError, RuntimeError, ValidationError):
        return None

    return None


def save(client_id: str, session: StoredSession) -> None:
    if not client_id:
        return

    try:
        keyring.set_password(SERVICE, client_id, session.model_dump_json())
    except (KeyringError, OSError, RuntimeError):
        # A system without a credential store can still use an in-memory session.
        return


def remove(client_id: str, session_id: str) -> None:
    session = load(client_id)
    if session is None or session.session_id != session_id:
        return

    try:
        keyring.delete_password(SERVICE, client_id)
    except (KeyringError, OSError, RuntimeError):
        return
