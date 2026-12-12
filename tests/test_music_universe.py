from uuid import UUID

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.music_universe import router
from app.service import music_universe as universe

DUO = {"id": str(UUID(int=1)), "name": "Test Duo", "type": "Group"}
SINGER = {"id": str(UUID(int=2)), "name": "Test Singer"}
GROUP = str(UUID(int=3))


@pytest.fixture
def client(monkeypatch):
    clear_cache = universe._fetch.cache_clear
    clear_cache()
    monkeypatch.setattr(universe, "_next_request", 0)
    monkeypatch.setattr(universe, "sleep", lambda seconds: None)
    app = FastAPI()
    app.include_router(router)
    yield TestClient(app, base_url="http://localhost/music-universe/")
    clear_cache()


def test_search_keeps_same_name_artists_and_paces_calls(client, monkeypatch):
    requests = []
    pauses = []

    def get(url, params, headers, timeout):
        requests.append(params)
        assert "Bryanuchem/resonance" in headers["User-Agent"]
        other = {**DUO, "id": SINGER["id"], "country": "NG"}
        return httpx.Response(200, json={"artists": [DUO, other]}, request=httpx.Request("GET", url))

    monkeypatch.setattr(universe.httpx, "get", get)
    monkeypatch.setattr(universe, "sleep", pauses.append)
    monkeypatch.setattr(universe, "monotonic", lambda: 10)
    rows = client.get("artists", params={"q": 'Test "Duo"'}).json()
    assert rows[0]["name"] == rows[1]["name"]
    assert rows[0]["id"] != rows[1]["id"]
    assert rows[1]["description"] == "Group · NG"
    assert requests[0]["query"] == 'artist:"Test \\"Duo\\""'
    client.get("artists", params={"q": 'Test "Duo"'})
    client.get("artists", params={"q": "New"})
    assert len(requests) == 2
    assert pauses[1] >= 1


def test_discography_and_editions_keep_distinct_ids(client, monkeypatch):
    release_id = str(UUID(int=4))
    recording_id = str(UUID(int=5))
    credits = [{"artist": DUO}, {"artist": SINGER}]

    def fetch(path, **params):
        if path == f"artist/{DUO['id']}":
            return {**DUO, "relations": [{"artist": SINGER, "type": "member of band"}]}
        if path == "release-group":
            assert params["offset"] == 100
            return {
                "release-group-count": 101,
                "release-groups": [{"id": GROUP, "title": "Spring", "artist-credit": credits}],
            }
        assert path == "release"
        assert str(params["release-group"]) == GROUP
        recording = {"id": recording_id, "title": "June", "artist-credit": credits}
        return {
            "release-count": 1,
            "releases": [{
                "id": release_id,
                "title": "Spring",
                "label-info": [{"label": None}],
                "media": [{"tracks": [{"recording": recording}]}],
            }],
        }

    monkeypatch.setattr(universe, "_fetch", fetch)
    entry = client.get(f"artists/{DUO['id']}?offset=100").json()
    assert entry["relationships"][0]["artist"]["id"] == SINGER["id"]
    assert entry["total"] == 101
    assert entry["groups"][0]["id"] == GROUP
    assert len(entry["groups"][0]["artists"]) == 2
    edition = client.get(f"release-groups/{GROUP}").json()["releases"][0]
    assert edition["id"] == release_id
    assert edition["recordings"][0]["id"] == recording_id
    assert edition["recordings"][0]["artists"][1]["name"] == SINGER["name"]


def test_unavailable_musicbrainz_does_not_return_fictional_results(client, monkeypatch):
    monkeypatch.setattr(universe.httpx, "get", lambda *a, **kw: httpx.Response(503))
    assert client.get("artists?q=Test").status_code == 503
    assert client.get("artists/bad-id").status_code == 422
    assert client.get(f"release-groups/{GROUP}?offset=-1").status_code == 422


def test_roles_are_only_from_recording_and_performed_work_relations(client, monkeypatch):
    recording_id = str(UUID(int=6))
    work = {
        "id": str(UUID(int=7)),
        "title": "Midsummer",
        "relations": [{"artist": DUO, "type": "writer"}],
    }

    def fetch(path, **params):
        assert path == f"recording/{recording_id}"
        assert "work-level-rels" in params["inc"]
        return {
            "id": recording_id,
            "title": "Midsummer (Live)",
            "artist-credit": [{"artist": DUO}],
            "relations": [
                {"type": "producer", "artist": SINGER, "attributes": ["additional"]},
                {"type": "performance", "work": work},
                {"type": "samples", "work": {**work, "id": str(UUID(int=8))}},
            ],
        }

    monkeypatch.setattr(universe, "_fetch", fetch)
    result = client.get(f"recordings/{recording_id}/credits").json()
    assert [role["label"] for role in result["recording"]["credits"]] == ["producer (additional)"]
    assert [entry["id"] for entry in result["works"]] == [work["id"]]
    assert result["works"][0]["credits"][0]["label"] == "writer"


def test_missing_roles_are_empty(client, monkeypatch):
    def fetch(path, **params):
        return {"id": GROUP, "title": "June", "artist-credit": [{"artist": SINGER}]}

    monkeypatch.setattr(universe, "_fetch", fetch)
    result = client.get(f"recordings/{GROUP}/credits").json()
    assert result["recording"]["credits"] == []
    assert result["works"] == []
