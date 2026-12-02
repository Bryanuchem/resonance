# Resonance

Resonance is a local-first music companion for listening, playlist curation, and exploring music data. The starter opens a home page and checks its connection to the API.

## Run locally

Use Python 3.12 and Node.js 22 or newer. From the repository root, start the backend in PowerShell:

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r backend/requirements-dev.txt
.\.venv\Scripts\python -m uvicorn app.main:app --app-dir backend --reload
```

In a second terminal, start the frontend:

```powershell
cd frontend
npm ci
npm run dev
```

Open [the app](http://localhost:5173) or [the API docs](http://127.0.0.1:8000/docs).

### Docker

Run `docker compose up --build` from the root. The app and API use ports 5173 and 8000 by default. Copy `.env.example` to `.env` to override those ports for Compose.

## Checks

From the root, run `.\.venv\Scripts\python -m pytest` and `npm --prefix frontend run build`.

## Roadmap

The next milestone is Spotify sign-in and a credential-free demo for the Listening Room. Later modules cover listening history, playlist editing, music relationships, historical statistics, and a standalone local Arcade.

See the [architecture notes](docs/architecture/README.md) and [contribution guide](CONTRIBUTING.md).
