from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field


class KworbArtist(BaseModel):
    id: str
    name: str


class KworbRank(BaseModel):
    id: str
    title: str
    streams: int
    daily: int | None = None
    credit: Literal["lead", "feature"] | None = None
    release_date: str | None = None


class KworbMonth(BaseModel):
    month: date
    streams: int


class KworbYear(BaseModel):
    year: int
    streams: int
    songs: list[KworbRank]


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
    observed_tracks: int | None = None
    undated_tracks: int | None = None
    release_tracks_total: int | None = None
    release_tracks_pending: int | None = None
    release_retry_at: datetime | None = None
    release_cross_editions: bool = False
    release_reconnect: bool = False
    release_indexing: bool = False
    observed_chart_dates: int | None = None
    lead_streams: int | None = None
    solo_streams: int | None = None
    feature_streams: int | None = None
    years: list[KworbYear] = Field(default_factory=list)


class KworbComparison(BaseModel):
    artists: list[KworbPerformance]
    indexing: bool = False
    source: Literal["fictional", "kworb", "local"] = "kworb"
