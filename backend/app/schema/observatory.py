from datetime import date
from uuid import UUID

from pydantic import BaseModel


class Artist(BaseModel):
    id: UUID
    name: str


class RankedListen(BaseModel):
    id: UUID
    title: str
    listens: int


class TrendPoint(BaseModel):
    month: date
    listens: int


class ArtistPerformance(BaseModel):
    artist: Artist
    listens: int
    trend: list[TrendPoint]
    songs: list[RankedListen]
    albums: list[RankedListen]


class ObservatoryComparison(BaseModel):
    artists: list[ArtistPerformance]
    coverage_start: date | None
    coverage_end: date | None
