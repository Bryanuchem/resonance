# Resonance

Resonance is a local-first music companion for listening, playlist curation, and exploring music data. The Listening Room includes a credential-free Demo and a Spotify player for your active Spotify device.

## Run locally

Use Python 3.12 and Node.js 22 or newer. From the repository root, start the backend in PowerShell:

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r backend/requirements-dev.txt
.\.venv\Scripts\python -m uvicorn app.main:app --app-dir backend --reload --no-access-log
```

In a second terminal, start the frontend:

```powershell
cd frontend
npm ci
npm run dev -- --host 127.0.0.1
```

Open [the app](http://127.0.0.1:5173) or [the API docs](http://127.0.0.1:8000/docs). Use `127.0.0.1` throughout so the frontend and OAuth callback share the same browser session.

### Connect Spotify

1. Register a Web API app in the [Spotify developer dashboard](https://developer.spotify.com/dashboard) and add `http://127.0.0.1:8000/api/auth/spotify/callback` as the exact redirect URI.
2. Copy `.env.example` to `.env` in the repository root. Set `SPOTIFY_CLIENT_ID` to the app's client ID. PKCE needs only the client ID.
3. Restart the backend, open the Listening Room, and choose **Connect Spotify**. Start a track on a Spotify device to see it in the room.

Spotify development mode requires Premium for the app owner and limits which accounts can use the app. See [Spotify's development mode guide](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide).

**Connect Spotify** requests playback, device control, playlists, liked tracks, and recent plays in one consent screen. Older sessions can use the same connection flow to grant the expanded permissions. Commands require an eligible active device. Start playback in Spotify if there is no active device.

On systems with an OS credential store, Resonance can restore the latest local Spotify session after a backend restart for up to 24 hours from sign-in. It refreshes Spotify access tokens during that window. **Disconnect Spotify** removes the saved session. Without a credential store, the session lasts until the backend stops. Demo mode works with the client ID blank and uses fictional metadata.

### Docker

Run `docker compose up --build` from the root. The app and API use ports 5173 and 8000 by default. If you override them in `.env`, update `RESONANCE_FRONTEND_ORIGIN` and `SPOTIFY_REDIRECT_URI` as needed. Register the updated redirect URI with Spotify.

## Checks

Run the backend and frontend checks from the repository root:

```powershell
.\.venv\Scripts\python -m pytest
npm --prefix frontend test
npm --prefix frontend run build
cd frontend
npx playwright install chromium
npm run test:browser
```

## Roadmap

The Listening Room has Cinema, Vinyl, Minimal, Ambient, Desktop, and fullscreen cover views. Fullscreen keeps the artist and track title visible and reveals the controls when you move the pointer. Move to the top center for the exit button or press Escape.

Open **Music, queue & devices** to search Spotify, browse playlists, liked tracks, and recent plays, or choose an available device. Enable **Spotify DJ session** in the drawer if Spotify does not identify the context as DJ. Queue actions are hidden during DJ sessions. Press Previous once to restart the track or twice quickly to go back, where Spotify permits those actions.

Shortcuts include **J** for rewind, **K** for play or pause, **L** for next, **+** and **−** for volume, **M** for mute, and **F** for fullscreen. Demo lets you select fictional tracks and try the seek and volume controls.

[Demo video](docs/devlog/listening-room/demo.mp4) · [Preview GIF](docs/devlog/listening-room/preview.gif) · [Development log](docs/devlog/2026-12-02-listening-room.md)

## Time Capsule

Open **Time Capsule** to see **On This Day**, then explore the full listening timeline and ranked summaries with date filters. Time Capsule imports Spotify Extended Streaming History ZIPs from a private local inbox. It reports duplicate and invalid records, and lets you review a batch before importing its valid rows.

See the [Time Capsule setup and import guide](docs/architecture/time-capsule.md) for the daily schedule and export downloader.

## Observatory

Start the app and open Observatory. Search for **Morrowfield** or **Hollow Coast** to compare fictional catalogue snapshots, then apply **2023** or **2024** to see which songs match and how missing dates affect coverage. The demo needs no provider credentials.

Chart history remains a gated backend API. **Imported stream history** shows fictional monthly song streams until an authorized local daily export is available. Historical monthly listeners and comprehensive catalogue-wide streaming history are deferred.

[Data and provider guide](docs/architecture/observatory.md) · [Close-out and screenshots](docs/devlog/2026-12-03-observatory.md) · [Demo GIF](docs/devlog/observatory/preview.gif)

Playlist Studio, Music Universe, and Arcade are room shells.

See the [architecture notes](docs/architecture/README.md) and [contribution guide](CONTRIBUTING.md).
