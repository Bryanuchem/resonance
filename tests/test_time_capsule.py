import json
from dataclasses import replace
from pathlib import Path
from zipfile import ZipFile

from fastapi.testclient import TestClient

from app.api import time_capsule
from app.main import app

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
        replace(time_capsule.settings, history_inbox=inbox, history_database=database),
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
