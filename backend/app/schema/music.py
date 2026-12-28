from typing import Annotated, Literal

from pydantic import BaseModel, Field

MusicKind = Literal["track", "album", "artist", "playlist", "episode"]
SearchKind = Literal["track", "album", "artist"]
MusicSource = Literal["search", "playlists", "liked", "recent"]


class MusicItem(BaseModel):
    title: str
    kind: MusicKind
    uri: str | None = None
    subtitle: str = ""
    url: str | None = None
    artwork_url: str | None = None
    playable: bool = True
    duration_ms: int | None = Field(default=None, gt=0)


class MusicPage(BaseModel):
    items: list[MusicItem] = Field(default_factory=list)
    next_offset: int | None = None
    next_cursor: str | None = None


class DeviceTransfer(BaseModel):
    device_id: str = Field(min_length=1, max_length=200)


class MusicSelection(BaseModel):
    uri: str = Field(pattern=r"^spotify:(track|album|artist|playlist):[A-Za-z0-9]{1,64}$")
    device_id: str | None = Field(default=None, min_length=1, max_length=200)


class MusicSequence(BaseModel):
    uris: list[Annotated[str, Field(pattern=r"^spotify:track:[A-Za-z0-9]{22}$")]] = Field(min_length=2, max_length=2)
