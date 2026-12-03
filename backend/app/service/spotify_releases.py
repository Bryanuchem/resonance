import json
from datetime import date
from pathlib import Path


def release_dates(directory: Path) -> dict[str, date]:
    """Read verified Spotify dates by track ID, retaining the earliest observation."""
    path = directory / "spotify-release-dates.json"
    if not path.is_file():
        return {}

    observations = json.loads(path.read_text(encoding="utf-8"))
    return {
        track_id: min(date.fromisoformat(day) for day in releases.values())
        for track_id, releases in observations.items()
        if releases
    }
