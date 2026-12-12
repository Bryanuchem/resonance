import asyncio
import base64
import hashlib
import time
from urllib.parse import parse_qs, urlsplit

import httpx
import pytest
from fastapi.testclient import TestClient

from app.constants.spotify import (
    SESSION_COOKIE,
    SPOTIFY_CONTROL_SCOPE,
    SPOTIFY_PLAYBACK_STATE_SCOPE,
)
from app.core.settings import Settings
from app.core.spotify_session_store import keyring
from app.main import app
from app.schema.spotify import SpotifyToken
from app.service import listening_room, music, spotify

AUTH = "/api/auth/spotify"
PLAYER = "/api/listening-room/now-playing"


@pytest.fixture(autouse=True)
def isolated_credential_store(monkeypatch):
    entries = {}
    monkeypatch.setattr(keyring, "get_password", lambda service, name: entries.get((service, name)))
    monkeypatch.setattr(
        keyring,
        "set_password",
        lambda service, name, secret: entries.__setitem__((service, name), secret),
    )
    monkeypatch.setattr(
        keyring,
        "delete_password",
        lambda service, name: entries.pop((service, name), None),
    )
    return entries


@pytest.fixture
def client():
    with TestClient(app, base_url="http://127.0.0.1") as browser:
        yield browser


def test_demo_works_without_a_spotify_session(client):
    response = client.get(PLAYER)

    assert response.status_code == 200
    assert response.json()["mode"] == "demo"
    assert response.json()["track"]["title"] == "After the Rain"
    assert response.json()["progress_ms"] == 47_000
    assert response.json()["duration_ms"] == 213_000
    assert response.json()["volume_percent"] == 65
    assert client.get(f"{PLAYER}?mode=spotify").json()["status"] == "disconnected"


def test_login_reports_missing_configuration(client, monkeypatch):
    monkeypatch.setattr("app.api.spotify.settings", Settings(spotify_client_id=""))

    assert client.get(f"{AUTH}/status").json() == {
        "configured": False,
        "connected": False,
        "can_control": False,
        "can_read_playback": False,
        "can_use_library": False,
        "can_publish": False,
    }
    assert client.get(f"{AUTH}/login").status_code == 503


@pytest.mark.parametrize("expire", [False, True])
def test_saved_session_restores_once_or_expires(monkeypatch, isolated_credential_store, expire):
    config = Settings(spotify_client_id="saved-session-test")
    monkeypatch.setattr(spotify, "settings", config)
    now = time.monotonic()
    session = spotify.SpotifySession(
        token=SpotifyToken(
            access_token="fake-access",
            refresh_token="fake-refresh",
            expires_in=3600,
        ),
        expires_at=now + (-1 if expire else 86400),
        token_expires_at=now + 3600,
    )
    spotify.persist_session("saved-test-cookie", session)

    restored = spotify.get_session("saved-test-cookie")
    if expire:
        assert restored is None
        assert not isolated_credential_store
    else:
        assert restored is not None
        assert restored.token.refresh_token == "fake-refresh"
        assert restored.expires_at == pytest.approx(session.expires_at, abs=0.01)
        spotify.disconnect("saved-test-cookie")
        assert spotify.get_session("saved-test-cookie") is None
        assert not isolated_credential_store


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
        SPOTIFY_PLAYBACK_STATE_SCOPE,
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


@pytest.mark.parametrize(
    ("action", "params"),
    [
        ("seek", {"position_ms": 0}),
        ("seek", {"position_ms": 47_000}),
        ("volume", {"volume_percent": 0}),
        ("volume", {"volume_percent": 100}),
    ],
)
@pytest.mark.parametrize("spotify_status", [200, 202, 204])
def test_seek_and_volume_send_spotify_query_parameters(
    client, monkeypatch, control_session, action, params, spotify_status,
):
    commands = []

    async def send(session_id, method, url):
        commands.append((session_id, method, httpx.URL(url)))
        return httpx.Response(spotify_status)

    monkeypatch.setattr(listening_room, "spotify_request", send)
    response = client.post(f"/api/listening-room/playback/{action}", params=params)

    assert response.status_code == 204
    assert commands == [
        ("control-test", "PUT", httpx.URL(
            f"https://api.spotify.com/v1/me/player/{action}",
            params=params,
        )),
    ]


@pytest.mark.parametrize(("action", "params", "method"), [
    ("shuffle", {"state": "true"}, "PUT"),
    ("repeat", {"state": "track"}, "PUT"),
    ("queue", {"uri": "spotify:track:Example1"}, "POST"),
])
def test_extended_player_commands(client, monkeypatch, control_session, action, params, method):
    async def send(session_id, actual_method, url):
        assert session_id == "control-test"
        assert actual_method == method
        assert httpx.URL(url) == httpx.URL(
            f"https://api.spotify.com/v1/me/player/{action}", params=params,
        )
        return httpx.Response(204)

    monkeypatch.setattr(listening_room, "spotify_request", send)
    assert client.post(f"/api/listening-room/playback/{action}", params=params).status_code == 204


def test_music_search_uses_development_mode_page_limit(client, monkeypatch, control_session):
    async def send(_session_id, method, url, *, body=None):
        assert method == "GET"
        request_url = httpx.URL(url)
        assert request_url.path == "/v1/search"
        assert request_url.params["type"] == "album"
        assert request_url.params["limit"] == "10"
        assert request_url.params["q"] == "Blue Windows"
        return httpx.Response(200, json={"albums": {"next": "another page", "items": [
            {"type": "album", "name": "Blue Windows", "uri": "spotify:album:Example2"},
        ]}})

    monkeypatch.setattr(music, "spotify_request", send)
    payload = client.get("/api/listening-room/music", params={
        "q": "Blue Windows", "kind": "album",
    }).json()
    assert payload["next_offset"] == 10
    assert payload["items"][0]["title"] == "Blue Windows"


def test_transfer_rejects_a_restricted_or_stale_device(client, monkeypatch, control_session):
    control_session.token.scope += f" {SPOTIFY_PLAYBACK_STATE_SCOPE}"

    async def send(_session_id, method, _url, *, body=None):
        assert method == "GET"
        return httpx.Response(200, json={"devices": [
            {"id": "restricted", "name": "Restricted speaker", "is_restricted": True},
        ]})

    monkeypatch.setattr(music, "spotify_request", send)
    for device_id in ("restricted", "no-longer-available"):
        response = client.post("/api/listening-room/devices/transfer", json={"device_id": device_id})
        assert response.status_code == 409


def test_library_without_scope_is_unavailable_without_calling_spotify(client, control_session):
    response = client.get("/api/listening-room/music", params={"source": "liked"})
    assert response.status_code == 403
    assert "Reconnect Spotify" in response.json()["detail"]


@pytest.mark.parametrize(
    ("action", "params"),
    [
        ("seek", {}),
        ("seek", {"position_ms": -1}),
        ("seek", {"position_ms": "1.5"}),
        ("volume", {}),
        ("volume", {"volume_percent": -1}),
        ("volume", {"volume_percent": 101}),
    ],
)
def test_seek_and_volume_reject_invalid_parameters(
    client, monkeypatch, control_session, action, params,
):
    async def send(*args):
        pytest.fail("Invalid slider values must never be sent to Spotify.")

    monkeypatch.setattr(listening_room, "spotify_request", send)
    response = client.post(f"/api/listening-room/playback/{action}", params=params)

    assert response.status_code == 422


def test_volume_cannot_bypass_origin_or_write_scope(client, monkeypatch, control_session):
    async def send(*args):
        pytest.fail("This request must never reach Spotify.")

    monkeypatch.setattr(listening_room, "spotify_request", send)
    endpoint = "/api/listening-room/playback/volume?volume_percent=50"

    assert client.post(endpoint, headers={"Origin": "https://example.com"}).status_code == 403
    control_session.token.scope = SPOTIFY_PLAYBACK_STATE_SCOPE
    assert client.post(endpoint).status_code == 403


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
                    "artists": [{"name": "A Test Artist"}, {"name": "Guest, Jr."}],
                    "album": {"name": "A Test Album"},
                },
            },
        )

    monkeypatch.setattr(listening_room, "fetch_playback", playback)
    data = client.get(f"{PLAYER}?mode=spotify").json()

    assert data["status"] == "paused"
    assert data["track"]["title"] == "A Test Track"
    assert data["track"]["artists"] == ["A Test Artist", "Guest, Jr."]


@pytest.mark.parametrize("playing", [True, False])
def test_unknown_spotify_audio_distinguishes_interlude_from_idle(playing):
    response = httpx.Response(
        200,
        request=httpx.Request("GET", "https://api.spotify.com"),
        json={"currently_playing_type": "unknown", "is_playing": playing, "item": None},
    )

    playback = listening_room.parse_playback(response)

    assert playback.status == ("interlude" if playing else "idle")
    assert playback.track is None
    assert playback.progress_ms is None


@pytest.mark.parametrize("first_type", ["track", "episode"])
def test_up_next_uses_only_the_first_queue_item(
    client, monkeypatch, control_session, first_type,
):
    async def send(session_id, method, url):
        assert (session_id, method, url) == (
            "control-test", "GET", "https://api.spotify.com/v1/me/player/queue",
        )
        return httpx.Response(200, json={"queue": [
            {"type": first_type, "name": "First in queue", "artists": [{"name": "Artist"}]},
            {"type": "track", "name": "Second in queue"},
        ]})

    monkeypatch.setattr(listening_room, "spotify_request", send)
    response = client.get("/api/listening-room/up-next")

    assert response.headers["Cache-Control"] == "no-store"
    if first_type == "track":
        assert response.json()["title"] == "First in queue"
    else:
        assert response.json() is None


@pytest.mark.parametrize(
    ("scope", "suffix", "device", "expected_volume"),
    [
        (SPOTIFY_CONTROL_SCOPE, "/currently-playing", None, None),
        (SPOTIFY_PLAYBACK_STATE_SCOPE, "", {"supports_volume": True, "volume_percent": 0}, 0),
        (SPOTIFY_PLAYBACK_STATE_SCOPE, "", {"supports_volume": False, "volume_percent": 65}, None),
        (SPOTIFY_PLAYBACK_STATE_SCOPE, "", None, None),
    ],
)
def test_player_state_preserves_track_timing_and_respects_device_volume_support(
    client, monkeypatch, control_session, scope, suffix, device, expected_volume,
):
    control_session.token.scope = scope
    requests = []

    async def send(session_id, method, url):
        requests.append((session_id, method, url))
        return httpx.Response(
            200,
            request=httpx.Request(method, url),
            json={
                "currently_playing_type": "track",
                "is_playing": True,
                "device": device,
                "progress_ms": 23_000,
                "item": {"name": "A Test Track", "duration_ms": 200_000},
            },
        )

    monkeypatch.setattr(listening_room, "spotify_request", send)
    status = client.get(f"{AUTH}/status").json()
    data = client.get(f"{PLAYER}?mode=spotify").json()

    assert status["can_read_playback"] is (scope == SPOTIFY_PLAYBACK_STATE_SCOPE)
    assert requests == [("control-test", "GET", f"https://api.spotify.com/v1/me/player{suffix}")]
    assert data["progress_ms"] == 23_000
    assert data["duration_ms"] == 200_000
    assert data["volume_percent"] == expected_volume


def test_full_player_state_with_no_active_playback_has_no_slider_values(
    client, monkeypatch, control_session,
):
    control_session.token.scope = SPOTIFY_PLAYBACK_STATE_SCOPE

    async def send(*args):
        return httpx.Response(204)

    monkeypatch.setattr(listening_room, "spotify_request", send)
    data = client.get(f"{PLAYER}?mode=spotify").json()

    assert data["status"] == "idle"
    assert data["progress_ms"] is None
    assert data["duration_ms"] is None
    assert data["volume_percent"] is None
