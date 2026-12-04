import os
from dataclasses import dataclass
from pathlib import Path
from zoneinfo import ZoneInfo

from dotenv import load_dotenv

project_root = Path(__file__).resolve().parents[3]
load_dotenv(project_root / ".env")
history_downloads_dir = os.getenv(
    "RESONANCE_HISTORY_DOWNLOADS", str(Path.home() / "Downloads"),
).strip()


@dataclass(frozen=True)
class Settings:
    observatory_live_providers: bool = os.getenv("RESONANCE_OBSERVATORY_LIVE_PROVIDERS") == "approved"
    spotify_client_id: str = os.getenv("SPOTIFY_CLIENT_ID", "").strip()
    spotify_redirect_uri: str = os.getenv(
        "SPOTIFY_REDIRECT_URI",
        "http://127.0.0.1:8000/api/auth/spotify/callback",
    )
    frontend_origin: str = os.getenv(
        "RESONANCE_FRONTEND_ORIGIN",
        "http://127.0.0.1:5173",
    ).rstrip("/")

    history_inbox: Path = Path(os.getenv(
        "RESONANCE_HISTORY_INBOX", str(project_root / "imports" / "time-capsule"),
    ))
    history_database: Path = Path(os.getenv(
        "RESONANCE_HISTORY_DATABASE", str(project_root / "data" / "time-capsule.sqlite3"),
    ))
    history_import_hour: int = int(os.getenv("RESONANCE_HISTORY_IMPORT_HOUR", "4"))
    history_downloads: Path | None = (
        Path(history_downloads_dir).expanduser() if history_downloads_dir else None
    )

    history_import_timezone: str = os.getenv("RESONANCE_HISTORY_IMPORT_TIMEZONE", "")

    observatory_dataset: Path = Path(os.getenv(
        "RESONANCE_OBSERVATORY_DATASET", str(project_root / "data" / "observatory.parquet"),
    ))

    def __post_init__(self):
        if not 0 <= self.history_import_hour <= 23:
            raise ValueError("RESONANCE_HISTORY_IMPORT_HOUR must be between 0 and 23.")
        if self.history_import_timezone:
            ZoneInfo(self.history_import_timezone)


settings = Settings()
