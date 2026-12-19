from dataclasses import replace

import pytest
from fastapi.testclient import TestClient

from app.api import time_capsule
from app.database.time_capsule import history_database
from app.main import app

BASE = "/api/time-capsule/insights"


@pytest.fixture
def capsule(tmp_path, monkeypatch):
    path = tmp_path / "test-capsule.sqlite"
    monkeypatch.setattr(time_capsule, "settings", replace(time_capsule.settings, history_database=path))
    return TestClient(app, base_url="http://localhost"), path


def add(path, rows):
    with history_database(path) as con:
        con.executemany("""
            INSERT INTO history_listens (id, ended_at, artist, title, album, played_ms, skipped)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        """, ((str(i), stamp + "+00:00", artist, title, "Album", ms, skip)
              for i, (stamp, artist, title, ms, skip) in enumerate(rows)))


def test_fixed_cohort_coverage_and_all_time_rank(capsule):
    client, path = capsule
    add(path, [
        ("2023-12-31T23:15:00", "Alpha", "Shared", 180_000, False),
        ("2024-01-03T00:10:00", "Beta", "Shared", 50_000, None),
        ("2024-01-03T00:11:00", "Beta", "Shared", 50_000, True),
        ("2025-02-04T00:11:00", "Beta", "Shared", 50_000, False),
        ("2025-02-05T00:11:00", "Gamma", "Again", 60_000, True),
    ])
    data = client.get(BASE, params={"start": "2024-01-01", "end": "2024-03-31", "zone": "Africa/Lagos",
                                    "metric": "plays"}).json()
    assert data["first_day"] == "2024-01-01"
    assert data["trend"]["months"] == ["2024-01", "2024-02", "2024-03"]
    assert data["trend"]["artists"][0]["months"] == [2, None, None]
    assert data["trend"]["observed_months"] == ["2024-01"]
    assert [x["artist"] for x in data["songs"]] == ["Beta", "Alpha"]
    assert data["songs"][0]["all_time_rank_plays"] == 1
    assert data["songs"][0]["all_time_rank_time"] == 2
    assert data["stats"]["known_skip"] == 2
    assert data["stats"]["skips"] == 1
    assert data["heatmap"][0][0] == 180_000
    assert data["heatmap"][2][1] == 100_000
    top_2025 = client.get(BASE, params={"start": "2025-01-01", "metric": "time"}).json()["artists"]
    assert top_2025[0]["artist"] == "Gamma" and top_2025[0]["all_time_rank_time"] == 3
    assert len({(x["artist"], x["title"]) for x in data["songs"]}) == 2
    across = client.get(BASE, params={"start": "2024-01-01", "end": "2025-12-31", "zone": "Africa/Lagos"}).json()
    series = next(x for x in across["trend"]["artists"] if x["artist"] == "Alpha")
    assert series["years"] == [180_000, 0]


def test_artist_song_detail_biography_and_comparison(capsule):
    client, path = capsule
    add(path, [
        ("2024-01-02T00:00:00", "North", "Night", 100_000, False),
        ("2024-01-02T00:03:00", "North", "Night", 100_000, False),
        ("2024-01-02T00:06:00", "North", "Night", 100_000, None),
        ("2024-12-02T00:00:00", "North", "Night", 100_000, False),
        ("2024-12-03T00:00:00", "North", "Day", 500_000, False),
    ])
    data = client.get(BASE).json()
    assert data["shelves"]["on_repeat"][0]["title"] == data["shelves"]["rediscovered"][0]["title"] == "Night"
    assert data["stats"]["active_days"] == 3 and data["stats"]["longest_streak"] == 2
    assert data["stats"]["first_seen_ms"] == 800_000 and data["stats"]["repeat_ms"] == 100_000
    artist = client.get(BASE + "/entity", params={"artist": "North"}).json()
    assert [song["title"] for song in artist["songs"]] == ["Day", "Night"]
    song = client.get(BASE + "/entity", params={"artist": "North", "title": "Night"}).json()
    assert song["entry"]["all_time_rank_time"] == 2 and song["entry"]["all_time_rank_plays"] == 1
    assert song["artist_rank"] == 2 and song["artist_share"] == pytest.approx(4 / 9)
    assert song["first_seen"] == "2024-01-02" and song["peak_month"] == "2024-01"
    assert song["peak_day_plays"] == 3 and song["peak_month_share"] == 0.75
    assert song["largest_gap_days"] == 335 and song["largest_gap_ended_on"] == "2024-12-02"
    assert sum(x["played_ms"] for x in song["months"]) == 400_000
    comp = client.get(BASE, params={
        "start": "2024-12-01", "end": "2024-12-31", "compare_start": "2024-01-01",
        "compare_end": "2024-01-31",
    }).json()["comparison"]
    assert comp["stats"]["plays"] == 3
    discovered = client.get(BASE, params={"start": "2024-12-01"}).json()["artist_discoveries"]
    assert discovered["first_seen"] == []
    assert discovered["rediscovered"][0]["days_since_previous"] == 335
    assert comp["movers"][0]["played_ms_change"] == 300_000
    empty = client.get(BASE + "/entity", params={"artist": "North", "title": "Night", "start": "2026-01-01"}).json()
    assert empty["entry"]["rank"] is None and empty["entry"]["all_time_rank_plays"] == 1


def test_timeline_pages_sort_and_demo_does_not_touch_imports(capsule):
    client, path = capsule
    demo = client.get(BASE, params={"demo": True}).json()
    assert len(demo["trend"]["artists"]) == len(demo["trend"]["songs"]) == 10
    assert not path.exists()
    assert client.get(BASE).json()["stats"]["plays"] == 0
    rows = [("2024-01-01T14:%02d:00" % i, "PRIVATE", "Sample", 1_000, None) for i in range(56)]
    add(path, rows)
    assert "PRIVATE" not in client.get(BASE, params={"demo": True}).text
    assert "Morrowfield" not in client.get(BASE).text
    resp = client.get(BASE + "/plays", params={"artist": "PRIVATE", "offset": 50})
    assert resp.headers["cache-control"] == "no-store"
    data = resp.json()
    assert data["total"] == 56 and len(data["listens"]) == 6
    assert data["listens"][0]["ended_at"] == "2024-01-01T14:05:00+00:00"
    local = client.get(BASE + "/plays", params={"zone": "Africa/Lagos", "weekday": 0, "hour": 15}).json()
    assert local["total"] == 56
    assert client.get(BASE + "/plays", params={"weekday": 1, "hour": 15}).json()["total"] == 0
    assert client.get(BASE, params={"compare_start": "2024-04-01"}).status_code == 400
    assert client.get(BASE + "/entity", params={"artist": "No match"}).status_code == 404
