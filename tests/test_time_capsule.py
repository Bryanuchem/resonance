import json
from dataclasses import replace
from datetime import date
from pathlib import Path
from time import monotonic, sleep
from zipfile import ZipFile

from fastapi.testclient import TestClient

from app.api import time_capsule
from app.main import app
from app.schema.time_capsule import Listen
from app.service.time_capsule import day_memory
from app.workers import time_capsule as capsule_worker

BASE = {
    "master_metadata_track_name": "Paper Moons",
    "master_metadata_album_artist_name": "The Lantern Hours",
    "master_metadata_album_album_name": "Blue Windows",
    "spotify_track_uri": "spotify:track:fictional",
    "ms_played": 90000,
    "skipped": True,
    "ip_addr": "192.0.2.1",
}


def write_archive(path, rows):
    with ZipFile(path, "w") as archive:
        archive.writestr("Export/Streaming_History_Audio_2024_0.json", json.dumps(rows))
        archive.writestr("Account.json", '{"private": "ignored"}')


def test_day_highlight_ranks_by_plays_before_listening_time():
    first = Listen(
        ended_at="2025-12-02T13:30:00Z", title="Paper Moons",
        artist="The Lantern Hours", album="Blue Windows", played_ms=30_000, skipped=False,
    )
    repeated = first.model_copy(update={"album": "Live Collection", "played_ms": 40_000})
    longer = first.model_copy(update={"title": "Night Ferry", "played_ms": 180_000})
    memory = day_memory(date(2025, 12, 2), [first, repeated, longer])
    assert memory.highlight.title == "Paper Moons"
    assert (memory.highlight_plays, memory.highlight_played_ms, memory.streams) == (2, 70_000, 3)


def test_private_export_confirmed_clear_and_persistent_import_pause(tmp_path, monkeypatch):
    inbox = tmp_path / "inbox"
    inbox.mkdir()
    settings = replace(
        time_capsule.settings,
        history_inbox=inbox,
        history_downloads=None,
        history_database=tmp_path / "history.sqlite",
    )
    monkeypatch.setattr(time_capsule, "settings", settings)
    archive = inbox / "history.zip"
    write_archive(archive, [{**BASE, "ts": "2025-12-02T13:30:00Z"}])
    client = TestClient(app, base_url="http://localhost")
    base_url = "/api/time-capsule"
    scan = base_url + "/imports/scan"
    history = base_url + "/history"
    export = history + "/export"
    status = base_url + "/status"
    resume = base_url + "/imports/resume"
    headers = {"X-Resonance-Action": "history-import", "Origin": settings.frontend_origin}
    assert client.post(scan, headers=headers).status_code == 204
    assert client.get(status).json() == {"revision": 1, "imports_paused": False}
    assert client.post(export, headers=headers).status_code == 403
    headers["X-Resonance-Action"] = "history-export"
    download = client.post(export, headers=headers)
    assert download.json() == client.get(history).json()["listens"]
    assert "192.0.2.1" not in download.text
    assert download.headers["cache-control"] == "no-store"

    def remove(request_headers, text="DELETE HISTORY", revision=1):
        return client.request(
            "DELETE", history, headers=request_headers,
            json={"confirmation": text, "revision": revision},
        ).status_code

    assert remove(headers) == 403
    headers["X-Resonance-Action"] = "history-clear"
    assert remove({"X-Resonance-Action": "history-clear"}) == 422
    assert remove({**headers, "Origin": "https://example.org"}) == 403
    assert remove(headers, text="DELETE") == 422
    assert remove(headers, revision=0) == 409
    assert client.get(history).json()["streams"] == 1
    assert remove(headers) == 204
    assert archive.is_file()
    assert client.get(status).json() == {"revision": 2, "imports_paused": True}
    headers["X-Resonance-Action"] = "history-import"
    assert client.post(scan, headers=headers).status_code == 409
    assert not capsule_worker.scan_inbox(None, settings.history_database, downloads=inbox)
    assert client.get(history).json()["streams"] == 0
    overview = client.get(base_url + "/on-this-day?day=2025-12-02").json()
    assert overview["imports_paused"] and not overview["reports"]
    assert client.post(resume + "?revision=2", headers=headers).status_code == 403
    headers["X-Resonance-Action"] = "history-resume"
    assert client.post(resume + "?revision=1", headers=headers).status_code == 409
    assert client.post(resume + "?revision=2", headers=headers).status_code == 204
    assert capsule_worker.scan_inbox(inbox, settings.history_database)
    assert client.get(history).json()["streams"] == 1


def test_history_ranks_every_track_and_compares_selected_artists(tmp_path, monkeypatch):
    settings = replace(
        time_capsule.settings,
        history_inbox=tmp_path / "inbox",
        history_downloads=None,
        history_database=tmp_path / "history.sqlite",
    )
    monkeypatch.setattr(time_capsule, "settings", settings)
    settings.history_inbox.mkdir()
    rows = [
        {
            **BASE, "ts": f"2025-12-02T13:{index:02d}:00Z",
            "master_metadata_track_name": f"Track {index}",
            "master_metadata_album_artist_name": "Hollow Coast" if index < 6 else "Morrowfield",
        }
        for index in range(8)
    ]
    rows.append({
        **BASE, "ts": "2025-12-03T13:00:00Z", "master_metadata_album_artist_name": "Hollow Coast",
    })
    write_archive(settings.history_inbox / "history.zip", rows)
    client = TestClient(app, base_url="http://localhost")
    assert client.post(
        "/api/time-capsule/imports/scan", headers={"X-Resonance-Action": "history-import"},
    ).status_code == 204
    endpoint = "/api/time-capsule/history"
    day = dict(start="2025-12-02", end="2025-12-02")
    comparison = client.get(endpoint, params={
        **day, "artist": "Hollow Coast", "compare": "Morrowfield",
    }).json()
    assert [item["plays"] for item in comparison["artists"]] == [6, 2]
    assert len(comparison["tracks"]) == 8
    assert len(comparison["albums"]) == 2
    assert comparison["albums"][0]["artist"] == "Hollow Coast"
    assert comparison["albums"][0]["title"] == "Blue Windows"
    assert comparison["tracks"][0]["artist"] == "Morrowfield"
    assert [(item["hour"], item["artist"], item["plays"]) for item in comparison["activity"]] == [
        (13, "Hollow Coast", 6),
        (13, "Morrowfield", 2),
    ]
    assert sum(point["played_ms"] for point in comparison["activity"]) == comparison["played_ms"]
    lifetime = client.get(endpoint, params={"artist": "Hollow Coast"}).json()
    assert lifetime["streams"] == 7
    assert lifetime["played_ms"] == 7 * BASE["ms_played"]
    assert lifetime["available_artists"] == ["Hollow Coast", "Morrowfield"]
    assert [point["plays"] for point in lifetime["activity"]] == [6, 1]
    assert all(point["hour"] is None for point in lifetime["activity"])
    all_artists = client.get(endpoint).json()
    assert [point["plays"] for point in all_artists["activity"]] == [8, 1]
    assert all(point["artist"] is None for point in all_artists["activity"])
    assert all_artists["months"][0]["plays"] == 9


def test_inbox_review_deduplication_and_local_date(tmp_path, monkeypatch):
    inbox = tmp_path / "inbox"
    inbox.mkdir()
    database = tmp_path / "history.sqlite"
    monkeypatch.setattr(
        time_capsule, "settings",
        replace(time_capsule.settings, history_inbox=inbox, history_database=database, history_downloads=None),
    )
    client = TestClient(app, base_url="http://localhost")
    first = {**BASE, "ts": "2024-12-01T23:30:00Z"}
    second = {**BASE, "ts": "2025-12-02T13:30:00Z", "ms_played": 30000}
    write_archive(inbox / "first.zip", [first])
    write_archive(inbox / "second.zip", [first, second, {"ts": "bad"}])
    write_archive(inbox / "in-progress.part", [second])
    headers = {"X-Resonance-Action": "history-import"}
    scan_url = "/api/time-capsule/imports/scan"
    overview_url = "/api/time-capsule/on-this-day?day=2026-12-02&zone=Africa/Lagos"

    assert client.post(scan_url).status_code == 422
    assert client.post(scan_url, headers=headers).status_code == 204
    overview = client.get(overview_url).json()
    assert [item["day"] for item in overview["memories"]] == ["2024-12-02"]
    pending = next(report for report in overview["reports"] if report["status"] == "review")
    assert pending["rejected"] == 1
    assert pending["can_import_valid"]

    review_url = f"{scan_url}?review={pending['id']}"
    assert client.post(review_url, headers=headers).status_code == 204
    assert client.post(review_url, headers=headers).status_code == 404
    assert client.post(scan_url, headers=headers).status_code == 204

    overview = client.get(overview_url).json()
    assert [item["day"] for item in overview["memories"]] == ["2025-12-02", "2024-12-02"]
    report = next(report for report in overview["reports"] if report["id"] == pending["id"])
    assert (report["imported"], report["duplicates"], report["rejected"]) == (1, 1, 1)
    history = client.get(
        "/api/time-capsule/history?start=2024-12-02&end=2024-12-02&zone=Africa/Lagos",
    ).json()
    assert history["streams"] == 1
    assert history["played_ms"] == 90000
    assert history["listens"][0]["skipped"] is True
    assert history["activity"] == [
        {"day": "2024-12-02", "hour": 0, "plays": 1, "played_ms": 90000, "artist": None},
    ]
    assert "192.0.2.1" not in database.read_bytes().decode(errors="ignore")
    assert len(list(Path(inbox).glob("*.zip"))) == 2


def test_downloaded_demo_zip_populates_both_views_without_a_manual_scan(tmp_path, monkeypatch):
    downloads = tmp_path / "Downloads"
    downloads.mkdir()
    settings = replace(
        time_capsule.settings,
        history_inbox=tmp_path / "inbox",
        history_downloads=downloads,
        history_database=tmp_path / "history.sqlite",
    )
    monkeypatch.setattr(time_capsule, "settings", settings)
    monkeypatch.setattr(capsule_worker, "settings", settings)
    monkeypatch.setattr(capsule_worker, "DOWNLOADS_SCAN_INTERVAL", 0.03)
    partial = downloads / "demo.zip.crdownload"
    write_archive(partial, [{**BASE, "ts": "2025-12-02T13:30:00Z"}])
    with ZipFile(downloads / "unrelated.zip", "w") as archive:
        archive.writestr("notes.txt", "Ignore this archive.")

    overview_url = "/api/time-capsule/on-this-day?day=2026-12-02&zone=Africa/Lagos"
    with TestClient(app, base_url="http://localhost") as client:
        assert client.get(overview_url).json()["reports"] == []
        completed = partial.rename(downloads / "demo.zip")
        deadline = monotonic() + 3
        while monotonic() < deadline:
            overview = client.get(overview_url).json()
            if overview["memories"]:
                break
            sleep(0.03)

        assert [report["filename"] for report in overview["reports"]] == ["demo.zip"]
        assert overview["memories"][0]["highlight"]["title"] == "Paper Moons"
        history_url = "/api/time-capsule/history?start=2025-12-02&end=2025-12-02&zone=Africa/Lagos"
        history = client.get(history_url).json()
        assert (history["streams"], history["played_ms"]) == (1, 90000)
        assert history["listens"][0]["artist"] == "The Lantern Hours"
        assert client.post(
            "/api/time-capsule/imports/scan", headers={"X-Resonance-Action": "history-import"},
        ).status_code == 204
        assert client.get(history_url).json()["streams"] == 1
        assert completed.is_file()
