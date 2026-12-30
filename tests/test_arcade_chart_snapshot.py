"""Offline tests for the metadata-only Arcade snapshot builder."""
import runpy
from pathlib import Path

import pytest

make_snapshot = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts" / "build_arcade_chart_snapshot.py"))["make_snapshot"]


def row(i, **kwargs):
    return {
        "recording_mbid": f"recording-{i}",
        "artist_name": "Artist",
        "track_name": f"Track {i}",
        "listen_count": 100 + i,
        **kwargs,
    }


def payload(rows):
    return {"recordings": rows, "from_ts": 1767225600, "to_ts": 1767830400, "range": "week"}


def test_excludes_conflicting_recording_ids_and_unidentified_entries():
    rows = [row(i) for i in range(6)]
    rows.extend([row(0, listen_count=900), row(6, recording_mbid=None)])
    snapshot = make_snapshot(payload(rows), "2026-01-09", "https://example.com/metadata")
    assert len(snapshot["rows"]) == 5
    assert all(r["id"] != "recording-0" for r in snapshot["rows"])
    assert snapshot["metric"] == "community listens"
    assert snapshot["retrieved"] == "2026-01-09"


def test_no_fictitious_fallback_on_bad_coverage_or_dates():
    with pytest.raises(ValueError, match="Insufficient"):
        make_snapshot(payload([row(1)]), "2026-01-09", "https://example.com/")
    with pytest.raises(ValueError, match="Unexpected observation dates"):
        make_snapshot(payload([row(i) for i in range(5)]), "2026-01-01", "https://example.com/")
