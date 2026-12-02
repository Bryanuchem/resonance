from typing import Literal

from pydantic import BaseModel

ListeningMode = Literal["demo", "spotify"]
PlaybackAction = Literal["play", "pause", "next", "previous"]
PlaybackStatus = Literal[
    "playing",
    "paused",
    "idle",
    "disconnected",
    "unavailable",
]


class Track(BaseModel):
    title: str
    artist: str
    album: str
    artwork_url: str | None = None
    spotify_url: str | None = None


class NowPlaying(BaseModel):
    mode: ListeningMode
    status: PlaybackStatus
    track: Track | None = None
    message: str | None = None
    retry_after_seconds: int | None = None
