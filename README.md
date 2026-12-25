# Resonance

Resonance is a local-first music companion with six rooms. Listen on a connected Spotify device, relive your listening history, draft a playlist, follow artist credits, compare catalogues or play a music quiz with friends.

| Room | Try it locally |
| --- | --- |
| [Listening Room](http://127.0.0.1:5173/) | Switch between five layouts, try fullscreen or control your active Spotify device. |
| [Time Capsule](http://127.0.0.1:5173/time-capsule) | Import an extended history ZIP. Revisit a day, rank songs and compare two artists over time. |
| [Playlist Studio](http://127.0.0.1:5173/playlist-studio) | Reorder the demo sequence, save a version, change it and restore it. |
| [Music Universe](http://127.0.0.1:5173/music-universe) | Explore a fictional network or search MusicBrainz for real releases and credits. |
| [Observatory](http://127.0.0.1:5173/observatory) | Compare catalogues and investigate the coverage of each number. |
| [Arcade](http://127.0.0.1:5173/arcade) | Play a solo round or set up a shared keyboard game. [Standalone Arcade](http://127.0.0.1:5173/standalone.html) runs without the API. |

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

### Install as a web app

Open Resonance at its usual local address in Chrome or Edge and use the
browser's **Install Resonance** / **Install app** option. The installed app
uses the Orbit icon and opens in its own window. The backend and frontend
still need to be running, and existing authentication and local database
settings are unchanged.

Installability requires a secure origin (loopback addresses such as
`http://127.0.0.1:5173` qualify; a remote device needs HTTPS). For phone
installation, serve both app and API from an authorized HTTPS origin and
configure the existing OAuth callback accordingly. Do not expose a private
history instance publicly. Installation does not enable offline playback,
persist private history in a service-worker cache, or change any provider
permissions. A public demo is a separate deployment decision.

### Connect Spotify

1. Register a Web API app in the [Spotify developer dashboard](https://developer.spotify.com/dashboard) and add `http://127.0.0.1:8000/api/auth/spotify/callback` as the exact redirect URI.
2. Copy `.env.example` to `.env` in the repository root. Set `SPOTIFY_CLIENT_ID` to the app's client ID. PKCE needs only the client ID.
3. Restart the backend, open the Listening Room, and choose **Connect Spotify**. Start a track on a Spotify device to see it in the room.

Spotify development mode requires Premium for the app owner and limits which accounts can use the app. See [Spotify's development mode guide](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide).

**Connect Spotify** requests playback, device control, playlist reading, private playlist creation, liked tracks and recent plays in one consent screen. Older sessions can reconnect to grant the expanded permissions. Commands require an eligible active device. Start playback in Spotify if there is no active device.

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

## Listening Room

The Listening Room has Cinema, Vinyl, Minimal, Ambient, Desktop, and fullscreen cover views. Fullscreen keeps the artist and track title visible and reveals the controls when you move the pointer. Move to the top center for the exit button or press Escape.

Open **Music, queue & devices** to search Spotify, browse playlists, liked tracks, and recent plays, or choose an available device. Enable **Spotify DJ session** in the drawer if Spotify does not identify the context as DJ. Queue actions are hidden during DJ sessions. Press Previous once to restart the track or twice quickly to go back, where Spotify permits those actions.

Shortcuts include **J** for rewind, **K** for play or pause, **L** for next, **+** and **−** for volume, **M** for mute, and **F** for fullscreen. The silent demo cycles through three fictional tracks with interactive controls.

[Demo video](docs/devlog/listening-room/demo.mp4) · [Preview GIF](docs/devlog/listening-room/preview.gif) · [Development log](docs/devlog/2026-12-02-listening-room.md)

## Time Capsule

**On This Day** shows the most-played track for each year on the same calendar date. Listening time breaks ties. **Full History** compares listening time for two artists and ranks tracks, artists and albums by plays or time. Choose one day for an hourly view. Plays include skips and partial plays.

**Listening Lab** adds a weekday/hour heatmap, period comparisons, and year/month trends for the
top ten artists and songs. Open an artist or song for all-time ranks, repeat patterns and the
plays behind the numbers. Choose **Fictional demo** to try it without a Spotify account.

Time Capsule imports Spotify Extended Streaming History ZIPs from a private local inbox. It reports duplicate and invalid records, and lets you review a batch before importing its valid rows.

**Data controls** exports your local plays as JSON. Clearing local history requires typed confirmation and pauses automatic imports. Original ZIPs remain on disk. See the [Time Capsule setup and import guide](docs/architecture/time-capsule.md) for the schedule and export downloader.

## Playlist Studio

Build a sequence beside a shelf of candidates. Drag or use the arrow buttons, add notes, compare two drafts or return to a saved version. Local drafts and versions live in this browser and support JSON backups.

Spotify drafts stay in the current tab. You can load accessible playlists, audition tracks and review the exact order before creating a new private copy. The source playlist stays intact. [Drafts and publishing](docs/architecture/playlist-studio.md)

![Playlist Studio with a five-track sequence and three candidates](docs/devlog/rooms/playlist-studio.png)

## Music Universe

Follow shared credits and relationships in a graph or browse the adjacent list. A release group connects editions of a title. Expand an edition to see its recordings, then open a recording to see available performance, production and songwriting credits. Live results depend on MusicBrainz coverage. [Metadata and relationships](docs/architecture/music-universe.md)

![The Music Universe map with six fictional connections](docs/devlog/rooms/music-universe.png)

## Observatory

Start the app and open Observatory. Search for **Morrowfield** or **Hollow Coast** to compare fictional catalogue snapshots, then apply **2023** or **2024** to see which songs match and how missing dates affect coverage. The demo needs no provider credentials.

Chart history remains a gated backend API. **Imported stream history** shows fictional monthly song streams until an authorized local daily export is available. Historical monthly listeners and comprehensive catalogue-wide streaming history are deferred.

[Data and provider guide](docs/architecture/observatory.md) · [Close-out and screenshots](docs/devlog/2026-12-03-observatory.md) · [Demo GIF](docs/devlog/observatory/preview.gif)

## Arcade

Pick Music IQ for a quick round with real release facts, Chart Wars for fictional numbers or Party Mix for a bit of everything. Name That Tune, Who Sang It, One Second Challenge and Music Auction use original demo melodies or files chosen on this device. Arcade does not read Spotify account data or Time Capsule.

See the [Arcade guide](arcade/README.md) for setup, scoring, game types, clip selection and local storage.

![Two fictional players answering a Music IQ question](docs/devlog/rooms/versus.png)

See the [architecture notes](docs/architecture/README.md) and [contribution guide](CONTRIBUTING.md).
