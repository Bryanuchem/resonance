# Scripts

Keep reusable repository maintenance and development scripts here.

## Observatory release dates

Observatory indexes missing Spotify release dates when you add an artist in
Catalogue Snapshot. Use this script to prepare metadata offline or verify an
alternate edition ahead of time.

From the repository root, run this in PowerShell with backend dependencies installed:

```powershell
$env:PYTHONPATH = 'backend'
.\.venv\Scripts\python.exe scripts\index_spotify_releases.py Wizkid Davido
```

The script checks Spotify track pages for IDs from each artist's Kworb catalogue.
It stores verified observations under `data/spotify-release-dates.json` by default.
Run it again to check tracks missing from that file.
Use `--same-recording KWORB_TRACK_ID OTHER_SPOTIFY_TRACK_ID` for an independently
verified alternate edition. The filter uses the earliest collected date and keeps
the Kworb count tied to the original track ID.
