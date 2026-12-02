import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[3] / ".env")


@dataclass(frozen=True)
class Settings:
    spotify_client_id: str = os.getenv("SPOTIFY_CLIENT_ID", "").strip()
    spotify_redirect_uri: str = os.getenv(
        "SPOTIFY_REDIRECT_URI",
        "http://127.0.0.1:8000/api/auth/spotify/callback",
    )
    frontend_origin: str = os.getenv(
        "RESONANCE_FRONTEND_ORIGIN",
        "http://127.0.0.1:5173",
    ).rstrip("/")


settings = Settings()
