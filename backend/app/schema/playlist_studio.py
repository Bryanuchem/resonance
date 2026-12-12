from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

from app.schema.music import MusicPage

TRACK_PATTERN = r"^spotify:track:[A-Za-z0-9]{22}$"
TrackURI = Annotated[str, Field(pattern=TRACK_PATTERN)]


class PlaylistPage(MusicPage):
    skipped: int


class PrivatePlaylist(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    uris: list[TrackURI] = Field(min_length=1, max_length=10000)
    confirmed: Literal[True]


class PublishedPlaylist(BaseModel):
    url: str
    confirmed_tracks: int
    issue: str | None = None
