import asyncio
import base64
import hashlib
import time
from urllib.parse import parse_qs, urlsplit

import httpx
import pytest
from fastapi.testclient import TestClient

from app.constants.spotify import SESSION_COOKIE, SPOTIFY_CONTROL_SCOPE
from app.core.settings import Settings
from app.main import app
from app.schema.spotify import SpotifyToken
from app.service import listening_room, spotify

AUTH = "/api/auth/spotify"
PLAYER = "/api/listening-room/now-playing"


@pytest.fixture
def client():
    with TestClient(app, base_url="http://127.0.0.1") as browser:
        yield browser


def test_demo_works_without_a_spotify_session(client):
    response = client.get(PLAYER)

    assert response.status_code == 200
    assert response.json()["mode"] == "demo"
    assert response.json()["track"]["title"] == "After the Rain"
    assert client.get(f"{PLAYER}?mode=spotify").json()["status"] == "disconnected"


def test_login_reports_missing_configuration(client, monkeypatch):
    monkeypatch.setattr("app.api.spotify.settings", Settings(spotify_client_id=""))

    assert client.get(f"{AUTH}/status").json() == {
        "configured": False,
        "connected": False,
        "can_control": False,
    }
    assert client.get(f"{AUTH}/login").status_code == 503


def test_oauth_state_login_and_logout(client, monkeypatch):
    config = Settings(spotify_client_id="test-client")
    monkeypatch.setattr("app.api.spotify.settings", config)
    monkeypatch.setattr(spotify, "settings", config)
    exchanges = []

    async def token_exchange(fields):
        exchanges.append(fields)
        return SpotifyToken(access_token="private-token", expires_in=3600)

    monkeypatch.setattr(spotify, "request_token", token_exchange)

    login = client.get(f"{AUTH}/login", follow_redirects=False)
    query = parse_qs(urlsplit(login.headers["location"]).query)
    assert query["scope"] == ["user-read-currently-playing"]
    assert query["code_challenge_method"] == ["S256"]
    assert "HttpOnly" in login.headers["set-cookie"]

    rejected = client.get(
        f"{AUTH}/callback",
        params={"code": "code", "state": "wrong"},
        follow_redirects=False,
    )
    assert rejected.headers["location"].endswith("?spotify=error")
    assert exchanges == []

    login = client.get(f"{AUTH}/login", follow_redirects=False)
    query = parse_qs(urlsplit(login.headers["location"]).query)
    state = query["state"][0]
    callback = client.get(
        f"{AUTH}/callback",
        params={"code": "code", "state": state},
        follow_redirects=False,
    )
    assert callback.headers["location"].endswith("?spotify=connected")
    verifier = exchanges[0]["code_verifier"]
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    expected_challenge = base64.urlsafe_b64encode(digest).decode("ascii").rstrip("=")
    assert query["code_challenge"] == [expected_challenge]
    assert "private-token" not in " ".join(callback.headers.get_list("set-cookie"))
    assert client.get(f"{AUTH}/status").json()["connected"] is True

    replay = client.get(
        f"{AUTH}/callback",
        params={"code": "code", "state": state},
        follow_redirects=False,
    )
    assert replay.headers["location"].endswith("?spotify=error")
    assert len(exchanges) == 1

    assert client.post(f"{AUTH}/logout").status_code == 204
    assert client.get(f"{AUTH}/status").json()["connected"] is False


def test_playback_permission_is_only_requested_when_enabled(client, monkeypatch):
    config = Settings(spotify_client_id="test-client")
    monkeypatch.setattr("app.api.spotify.settings", config)
    monkeypatch.setattr(spotify, "settings", config)

    response = client.get(f"{AUTH}/login?controls=true", follow_redirects=False)
    query = parse_qs(urlsplit(response.headers["location"]).query)

    assert query["scope"][0].split() == [
        "user-read-currently-playing",
        SPOTIFY_CONTROL_SCOPE,
    ]


@pytest.fixture
def control_session(client, monkeypatch):
    now = time.monotonic()
    session = spotify.SpotifySession(
        token=SpotifyToken(
            access_token="test-access",
            expires_in=3600,
            scope=SPOTIFY_CONTROL_SCOPE,
        ),
        expires_at=now + 3600,
        token_expires_at=now + 3600,
    )
    monkeypatch.setitem(spotify.sessions, "control-test", session)
    client.cookies.set(SESSION_COOKIE, "control-test")
    return session


@pytest.mark.parametrize(
    ("action", "method"),
    [("play", "PUT"), ("pause", "PUT"), ("next", "POST"), ("previous", "POST")],
)
def test_playback_commands_target_spotify_active_device(
    client, monkeypatch, control_session, action, method,
):
    commands = []

    async def send(session_id, verb, url):
        commands.append((session_id, verb, url))
        return httpx.Response(204)

    monkeypatch.setattr(listening_room, "spotify_request", send)

    assert client.get(f"{AUTH}/status").json()["can_control"] is True
    assert client.post(f"/api/listening-room/playback/{action}").status_code == 204
    assert commands == [
        ("control-test", method, f"https://api.spotify.com/v1/me/player/{action}"),
    ]


def test_playback_commands_reject_invalid_origin_and_read_only_session(
    client, monkeypatch, control_session,
):
    async def send(*args):
        pytest.fail("The request must be rejected before calling Spotify.")

    monkeypatch.setattr(listening_room, "spotify_request", send)
    endpoint = "/api/listening-room/playback/next"

    external = client.post(endpoint, headers={"Origin": "https://example.com"})
    assert external.status_code == 403

    control_session.token.scope = "user-read-currently-playing"
    assert client.get(f"{AUTH}/status").json()["can_control"] is False
    assert client.post(endpoint).status_code == 403

    client.cookies.clear()
    assert client.post(endpoint).status_code == 401


@pytest.mark.parametrize(("spotify_status", "api_status"), [(404, 409), (429, 429)])
def test_playback_commands_report_device_and_rate_limit_errors(
    client, monkeypatch, control_session, spotify_status, api_status,
):
    async def send(*args):
        return httpx.Response(spotify_status, headers={"Retry-After": "30"})

    monkeypatch.setattr(listening_room, "spotify_request", send)
    response = client.post("/api/listening-room/playback/pause")

    assert response.status_code == api_status
    if spotify_status == 429:
        assert response.headers["Retry-After"] == "30"


def test_expired_token_refresh_preserves_existing_refresh_token(monkeypatch):
    now = time.monotonic()
    session = spotify.SpotifySession(
        token=SpotifyToken(
            access_token="expired",
            refresh_token="refresh",
            expires_in=3600,
        ),
        expires_at=now + 3600,
        token_expires_at=now - 1,
    )
    monkeypatch.setitem(spotify.sessions, "refresh-test", session)
    exchanges = []

    async def refresh(fields):
        exchanges.append(fields)
        return SpotifyToken(access_token="renewed", expires_in=3600)

    monkeypatch.setattr(spotify, "request_token", refresh)

    async def get_tokens():
        return await asyncio.gather(
            spotify.get_access_token("refresh-test"),
            spotify.get_access_token("refresh-test"),
        )

    assert asyncio.run(get_tokens()) == ["renewed", "renewed"]
    assert exchanges == [{"grant_type": "refresh_token", "refresh_token": "refresh"}]
    assert session.token.refresh_token == "refresh"


@pytest.mark.parametrize(
    ("status_code", "expected_status"),
    [(204, "idle"), (403, "unavailable"), (429, "unavailable")],
)
def test_spotify_playback_status(client, monkeypatch, status_code, expected_status):
    async def playback(_session_id):
        return httpx.Response(status_code, headers={"Retry-After": "30"})

    monkeypatch.setattr(listening_room, "fetch_playback", playback)
    response = client.get(f"{PLAYER}?mode=spotify")

    assert response.json()["status"] == expected_status
    if status_code == 429:
        assert response.json()["retry_after_seconds"] == 30


def test_spotify_maps_a_paused_track(client, monkeypatch):
    async def playback(_session_id):
        return httpx.Response(
            200,
            request=httpx.Request("GET", "https://api.spotify.com"),
            json={
                "currently_playing_type": "track",
                "is_playing": False,
                "item": {
                    "name": "A Test Track",
                    "artists": [{"name": "A Test Artist"}],
                    "album": {"name": "A Test Album"},
                },
            },
        )

    monkeypatch.setattr(listening_room, "fetch_playback", playback)
    data = client.get(f"{PLAYER}?mode=spotify").json()

    assert data["status"] == "paused"
    assert data["track"]["title"] == "A Test Track"
