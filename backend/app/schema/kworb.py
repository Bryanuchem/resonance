from datetime import date

from pydantic import BaseModel


class KworbArtist(BaseModel):
    id: str
    name: str


class KworbRank(BaseModel):
    id: str
    title: str
    streams: int
    daily: int | None = None


class KworbMonth(BaseModel):
    month: date
    streams: int


class KworbPerformance(BaseModel):
    artist: KworbArtist
    streams: int | None
    daily: int | None = None
    songs_as_of: date | None = None
    albums_as_of: date | None = None
    songs: list[KworbRank]
    albums: list[KworbRank]
    trend: list[KworbMonth]
    chart_tracks: int = 0
    chart_indexed: int = 0
    chart_failed: int = 0


class KworbComparison(BaseModel):
    artists: list[KworbPerformance]
    indexing: bool = False
