"""Collect release dates from Spotify's public track metadata for Kworb track IDs."""

import argparse
import json
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import date

import httpx
from bs4 import BeautifulSoup, SoupStrainer

from app.service import kworb


def lookup(client, track_id):
    try:
        response = client.get(f"/track/{track_id}")
        response.raise_for_status()
        document = BeautifulSoup(response.text, "html.parser", parse_only=SoupStrainer("meta"))
        metadata = {
            tag.get("property") or tag.get("name"): tag.get("content")
            for tag in document.find_all("meta")
        }
        album = metadata.get("music:album")
        released = metadata.get("music:release_date")
        if album and released:
            return {album: date.fromisoformat(released).isoformat()}
    except (httpx.HTTPError, ValueError):
        return {}
    return {}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("artists", nargs="+", help="Exact Kworb artist names")
    parser.add_argument(
        "--same-recording", action="append", nargs=2, default=[],
        metavar=("KWORB_TRACK_ID", "OTHER_SPOTIFY_TRACK_ID"),
        help="Add an alternate Spotify edition independently verified as the same recording.",
    )
    args = parser.parse_args()
    path = kworb.DATA_DIRECTORY / "spotify-release-dates.json"
    observations = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    identifiers = set()
    for name in args.artists:
        artist = next((item for item in kworb.search_artists(name) if item.name.casefold() == name.casefold()), None)
        if artist is None:
            parser.error(f"Artist not found: {name}")
        document = kworb.pages.load(f"artist/{artist.id}_songs.html")
        identifiers.update(song.id for song in kworb.snapshot_ranks(document, "Song Title", kworb.TRACK_LINK))

    missing = sorted(identifiers - observations.keys())
    for track_id, alternate_id in args.same_recording:
        if track_id not in identifiers or not re.fullmatch(kworb.ID_PATTERN, alternate_id):
            parser.error("Provide a track in the selected catalogue and a valid alternate Spotify track ID.")
    print(f"Checking {len(missing)} of {len(identifiers)} track IDs with Spotify.", flush=True)
    with httpx.Client(base_url="https://open.spotify.com", timeout=12) as client:
        with ThreadPoolExecutor(max_workers=4) as workers:
            for index, (track_id, releases) in enumerate(
                zip(missing, workers.map(lambda identifier: lookup(client, identifier), missing)), start=1,
            ):
                if releases:
                    observations[track_id] = releases
                if index % 25 == 0 or index == len(missing):
                    save(path, observations)
                    print(f"Checked {index}/{len(missing)}.", flush=True)
        for track_id, alternate_id in args.same_recording:
            releases = lookup(client, alternate_id)
            if not releases:
                parser.error(f"No Spotify release date available for alternate track {alternate_id}.")
            observations.setdefault(track_id, {}).update(releases)
        if args.same_recording:
            save(path, observations)
    print(f"Verified dates for {len(identifiers & observations.keys())}/{len(identifiers)} track IDs.")


def save(path, observations):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(observations, indent=4) + "\n", encoding="utf-8")
    temporary.replace(path)


if __name__ == "__main__":
    main()
