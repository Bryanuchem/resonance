from typing import Literal

from pydantic import BaseModel, Field

ListeningMode = Literal["demo", "spotify"]
PlaybackAction = Literal["play", "pause", "next", "previous"]
PlaybackCommand = PlaybackAction | Literal["seek", "volume"]
PlaybackStatus = Literal[
    "playing",
    "paused",
    "idle",
    "interlude",
    "disconnected",
    "unavailable",
]


class Track(BaseModel):
    title: str
    artist: str
    artists: list[str] = Field(default_factory=list)
    album: str
    artwork_url: str | None = None
    spotify_url: str | None = None


class NowPlaying(BaseModel):
    mode: ListeningMode
    status: PlaybackStatus
    track: Track | None = None
    message: str | None = None
    retry_after_seconds: int | None = None
    progress_ms: int | None = None
    duration_ms: int | None = None
    volume_percent: int | None = None
