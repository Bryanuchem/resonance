from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel


class Listen(BaseModel):
    ended_at: datetime
    title: str
    artist: str | None
    album: str | None
    played_ms: int
    skipped: bool | None


class ImportReport(BaseModel):
    id: str
    filename: str
    status: Literal["imported", "review"]
    imported: int
    duplicates: int
    rejected: int
    issue: str | None = None
    can_import_valid: bool = False


class DayMemory(BaseModel):
    day: date
    streams: int
    played_ms: int
    highlight: Listen


class HistoryOverview(BaseModel):
    first_day: date | None
    last_day: date | None
    memories: list[DayMemory]
    nearby_day: date | None
    reports: list[ImportReport]


class HistoryTotal(BaseModel):
    label: str
    played_ms: int


class HistoryPage(BaseModel):
    streams: int
    played_ms: int
    months: list[HistoryTotal]
    artists: list[HistoryTotal]
    tracks: list[HistoryTotal]
    listens: list[Listen]
    offset: int
