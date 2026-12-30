"""Create an importable Arcade chart snapshot from public ListenBrainz metadata only.

The response contains release-level rows. Keep only uniquely identified
recordings and release titles; do not add counts for competing editions.
No Spotify APIs, audio, user listening histories, credentials or cover art.
"""
from __future__ import annotations

import argparse
from collections import Counter
from datetime import UTC, datetime
import json
from pathlib import Path
from unicodedata import normalize
from urllib.request import Request, urlopen

API = "https://api.listenbrainz.org/1/stats/sitewide/recordings"
USER_AGENT = "ResonanceArcade/1.0 (https://github.com/Bryanuchem/resonance)"


def make_snapshot(payload: dict, retrieved: str, url: str) -> dict:
    def name(row):
        return normalize("NFKC", f"{row.get('artist_name', '')} / {row.get('track_name', '')}").casefold().strip()

    data = payload["recordings"]
    ids = Counter(r.get("recording_mbid") for r in data)
    names = Counter(name(r) for r in data)
    rows = [
        {"id": r["recording_mbid"], "artist": r["artist_name"], "title": r["track_name"], "value": r["listen_count"]}
        for r in data
        if r.get("recording_mbid")
        and ids[r["recording_mbid"]] == names[name(r)] == 1
        and isinstance(r.get("track_name"), str) and r["track_name"].strip()
        and isinstance(r.get("artist_name"), str) and r["artist_name"].strip()
        and type(r.get("listen_count")) is int and r["listen_count"] >= 0
    ]
    if len(rows) < 4:
        raise ValueError("Insufficient uniquely identified rows; no game snapshot written.")
    start, end = (datetime.fromtimestamp(payload[k], UTC).date().isoformat() for k in ("from_ts", "to_ts"))
    if end < start or end > retrieved:
        raise ValueError("Unexpected observation dates; no game snapshot written.")
    return {
        "id": f"listenbrainz-{payload['range']}-{start}-{end}-{retrieved}",
        "name": "ListenBrainz community recording snapshot",
        "metric": "community listens",
        "from": start, "to": end, "retrieved": retrieved,
        "sourceUrl": url,
        "rows": rows,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="New JSON snapshot to import; existing files are not overwritten")
    parser.add_argument("--range", choices=["week", "month", "quarter", "year", "all_time"], default="week")
    args = parser.parse_args()
    url = f"{API}?range={args.range}&count=100"
    with urlopen(Request(url, headers={"User-Agent": USER_AGENT}), timeout=40) as response:
        payload = json.load(response)["payload"]
    snapshot = make_snapshot(payload, datetime.now(UTC).date().isoformat(), url)
    with args.output.open("x", encoding="utf-8") as output:
        json.dump(snapshot, output, ensure_ascii=False, indent=2)
    print(f"{len(snapshot['rows'])} validated observations; import {args.output} in Chart Wars.")


if __name__ == "__main__":
    main()
