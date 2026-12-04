import json
from dataclasses import replace
from pathlib import Path
from time import monotonic, sleep
from zipfile import ZipFile

from fastapi.testclient import TestClient

from app.api import time_capsule
from app.main import app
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
