# Resonance

Resonance is a local-first music companion for listening, playlist curation, and exploring music data. Its first Listening Room slice shows a fictional track in Demo mode and can display the current track from a connected Spotify account.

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

Initial Spotify sign-in requests current playback access. In Spotify mode, choose **Enable Spotify playback controls** for Play, Pause, Previous, Next, and seeking. Resonance also requests playback state to show the active device’s volume when Spotify exposes it. Existing connections can add that permission through **Enable Spotify device volume**. Commands target the active Spotify device and require Premium. Start playback in Spotify first if there is no active device.

Tokens live in the local backend process, and playback responses are transient. **Disconnect Spotify** clears the local session. Restarting the backend also clears it. Demo mode works with the client ID blank and uses fictional metadata.

### Docker

Run `docker compose up --build` from the root. The app and API use ports 5173 and 8000 by default. If you override them in `.env`, update `RESONANCE_FRONTEND_ORIGIN` and `SPOTIFY_REDIRECT_URI` as needed. Register the updated redirect URI with Spotify.

## Checks

From the root, run `.\.venv\Scripts\python -m pytest` and `npm --prefix frontend run build`.

## Roadmap

The Listening Room has Cinema, Vinyl, Minimal, Ambient, and Desktop views. **Fullscreen cover** shows only the album art. Press Escape to return. Demo mode includes a simulated seek bar and volume slider. The room navigation also includes shells for Time Capsule, Playlist Studio, Music Universe, Observatory, and Arcade.

See the [architecture notes](docs/architecture/README.md) and [contribution guide](CONTRIBUTING.md).
