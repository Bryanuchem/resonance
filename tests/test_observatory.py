import json
from datetime import datetime, timezone
from dataclasses import replace
from uuid import UUID

from fastapi.testclient import TestClient

from app.api import observatory
from app.main import app
from scripts.build_observatory_dataset import build

ARTISTS = [str(UUID(int=value)) for value in (1, 2, 3)]
SONGS = [str(UUID(int=value)) for value in (4, 5)]
RELEASES = [str(UUID(int=value)) for value in (6, 7)]
ALBUM = str(UUID(int=8))


def make_listen(day, song, release, names):
    ts = datetime.fromisoformat(day).replace(tzinfo=timezone.utc).timestamp()
    return json.dumps({
        "listened_at": int(ts),
        "user_name": "discarded",
        "track_metadata": {
            "track_name": ["Older song", "New song"][song],
            "mbid_mapping": {
                "recording_mbid": SONGS[song],
                "release_mbid": RELEASES[release],
                "artists": [
                    {"artist_mbid": ARTISTS[index], "artist_credit_name": f"Artist {index + 1}"}
                    for index in names
                ],
            },
        },
    })


def test_observatory_import_search_and_independent_filters(tmp_path, monkeypatch):
    shard = tmp_path / "sample.listens"
    shard.write_text("\n".join([
        make_listen("2022-12-31", 0, 0, [0]),
        make_listen("2023-01-01", 0, 0, [0]),
        make_listen("2023-02-01", 1, 1, [0, 1, 2]),
        "malformed",
    ]))
    recordings = tmp_path / "recordings.csv"
    recordings.write_text(f"recording_id,release_year\n{SONGS[0]},2022\n{SONGS[1]},2023\n")
    albums = tmp_path / "albums.csv"
    albums.write_text(
        f"release_id,album_id,album_name,release_year\n"
        f"{RELEASES[0]},{ALBUM},One Album,2023\n"
        f"{RELEASES[1]},{ALBUM},One Album,2023\n",
    )
    dataset = tmp_path / "community.parquet"
    assert build([shard, shard], dataset, recordings, albums) == (3, 1)

    monkeypatch.setattr(
        observatory, "settings", replace(observatory.settings, observatory_dataset=dataset),
    )
    client = TestClient(app, base_url="http://localhost")
    root = "/api/observatory"
    assert len(client.get(f"{root}/artists?q=artist").json()) == 3
    assert client.get(f"{root}/artists?q=artist%202").json()[0]["id"] == ARTISTS[1]
    single = client.get(f"{root}/comparison?artist={ARTISTS[0]}").json()
    assert single["artists"][0]["listens"] == 3
    assert single["coverage_start"] == "2022-12-31"
    assert single["artists"][0]["albums"][0]["listens"] == 3

    response = client.get(f"{root}/comparison", params=[
        *(("artist", artist) for artist in ARTISTS),
        ("start", "2023-01-01"),
        ("end", "2023-12-31"),
        ("release_year", 2023),
    ])
    assert response.status_code == 200, response.text
    result = response.json()
    assert [artist["listens"] for artist in result["artists"]] == [1, 1, 1]
    first = result["artists"][0]
    assert first["trend"] == [{"month": "2023-02-01", "listens": 1}]
    assert first["songs"][0]["title"] == "New song"
    assert first["albums"][0]["listens"] == 2


def test_observatory_empty_dataset(tmp_path, monkeypatch):
    monkeypatch.setattr(
        observatory, "settings",
        replace(observatory.settings, observatory_dataset=tmp_path / "missing.parquet"),
    )
    client = TestClient(app, base_url="http://localhost")
    result = client.get("/api/observatory/comparison")
    assert result.status_code == 200, result.text
    assert result.json() == {"artists": [], "coverage_start": None, "coverage_end": None}
