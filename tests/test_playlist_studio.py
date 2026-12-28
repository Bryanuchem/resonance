from urllib.parse import parse_qs, urlsplit

import httpx
import pytest
from fastapi.testclient import TestClient

from app.constants.spotify import SPOTIFY_PLAYLIST_WRITE
from app.core.settings import Settings
from app.main import app
from app.service import music, spotify

PUBLISH = "/api/playlist-studio/publish"
PLAYLIST_ID = "a" * 22
TRACKS = [f"spotify:track:{index:022}" for index in range(101)]
DRAFT = {"name": " Friday ", "uris": TRACKS, "confirmed": True}


@pytest.fixture
def client():
    return TestClient(app, base_url="http://localhost")


@pytest.fixture
def authorized(monkeypatch):
    monkeypatch.setattr(music, "get_session", lambda _: True)
    monkeypatch.setattr(music, "has_scope", lambda _, scope: True)


def test_library_sign_in_requests_private_playlist_access(client, monkeypatch):
    config = Settings(spotify_client_id="testing")
    monkeypatch.setattr("app.api.spotify.settings", config)
    monkeypatch.setattr(spotify, "settings", config)
    response = client.get("/api/auth/spotify/login?controls=true&library=true", follow_redirects=False)
    scopes = parse_qs(urlsplit(response.headers["location"]).query)["scope"][0].split()
    assert SPOTIFY_PLAYLIST_WRITE in scopes
    assert "playlist-modify-public" not in scopes


def test_playlist_publication_requires_explicit_confirmation_and_scope(client, monkeypatch):
    assert client.post(PUBLISH, json=DRAFT).status_code == 401
    monkeypatch.setattr(music, "get_session", lambda _: True)
    monkeypatch.setattr(music, "has_scope", lambda _, scope: False)
    assert client.post(PUBLISH, json=DRAFT).status_code == 403
    assert client.post(PUBLISH, json=DRAFT, headers={"Origin": "https://example.org"}).status_code == 403
    for change in [{"confirmed": False}, {"uris": []}, {"name": " "}, {"uris": ["spotify:local:x"]}]:
        assert client.post(PUBLISH, json=DRAFT | change).status_code == 422


@pytest.mark.parametrize("fail_last", [True, False])
def test_private_copy_preserves_order_and_reports_partial_writes(client, authorized, monkeypatch, fail_last):
    calls = []

    async def send(session, method, url, *, body):
        assert method == "POST"
        calls.append((urlsplit(url).path, body))
        if len(calls) == 1:
            return httpx.Response(201, json={"id": PLAYLIST_ID})
        if fail_last and len(calls) == 3:
            return httpx.Response(429, headers={"Retry-After": "4"})
        return httpx.Response(201, json={"snapshot_id": "version"})

    monkeypatch.setattr(music, "spotify_request", send)
    response = client.post(PUBLISH, json=DRAFT)
    assert response.status_code == 201
    assert calls == [
        ("/v1/me/playlists", {"name": "Friday", "public": False}),
        (f"/v1/playlists/{PLAYLIST_ID}/items", {"uris": TRACKS[:100]}),
        (f"/v1/playlists/{PLAYLIST_ID}/items", {"uris": TRACKS[100:]}),
    ]
    result = response.json()
    assert result["confirmed_tracks"] == (100 if fail_last else 101)
    assert bool(result["issue"]) == fail_last
    assert result["url"] == f"https://open.spotify.com/playlist/{PLAYLIST_ID}"


def test_import_counts_unavailable_items_when_paginating(client, authorized, monkeypatch):
    track = {"uri": TRACKS[0], "name": "Rain", "type": "track"}

    async def send(session, method, url, **kwargs):
        assert method == "GET"
        assert urlsplit(url).path == f"/v1/playlists/{PLAYLIST_ID}/items"
        return httpx.Response(200, json={
            "items": [
                {"item": track}, {"track": track}, {"item": None}, None,
                {"item": track, "is_local": True}, {"item": track | {"type": "episode"}},
            ],
            "next": "another page",
        })

    monkeypatch.setattr(music, "spotify_request", send)
    response = client.get("/api/listening-room/music/playlist", params={
        "uri": f"spotify:playlist:{PLAYLIST_ID}", "offset": 50,
    })
    assert response.status_code == 200
    assert response.json()["next_offset"] == 56
    assert response.json()["skipped"] == 4
    assert [track["title"] for track in response.json()["items"]] == ["Rain", "Rain"]


def test_audition_pair_requires_exactly_two_tracks_and_respects_origin(client, monkeypatch):
    path = "/api/listening-room/music/play-sequence"
    calls = []

    async def command(session, method, url, body):
        calls.append((session, method, url, body))

    monkeypatch.setattr(music, "player_command", command)
    assert client.post(path, json={"uris": TRACKS[:1]}).status_code == 422
    assert client.post(path, json={"uris": TRACKS[:3]}).status_code == 422
    assert client.post(path, json={"uris": [TRACKS[0], "spotify:album:" + PLAYLIST_ID]}).status_code == 422
    assert client.post(path, json={"uris": TRACKS[:2]}, headers={"Origin": "https://example.org"}).status_code == 403
    assert calls == []
    response = client.post(path, json={"uris": list(reversed(TRACKS[:2]))})
    assert response.status_code == 204
    assert response.headers["cache-control"] == "no-store"
    assert calls == [(None, "PUT", music.SPOTIFY_PLAYER_URL + "/play", {"uris": list(reversed(TRACKS[:2]))})]


def test_music_duration_only_preserves_valid_track_duration():
    track = {"uri": TRACKS[0], "name": "Rain", "type": "track", "duration_ms": 123456}
    assert music.parse_item(track).duration_ms == 123456
    for value in [None, -1, 0, "123", True, 1.5]:
        assert music.parse_item(track | {"duration_ms": value}).duration_ms is None
    assert music.parse_item(track | {"type": "album"}).duration_ms is None
