from uuid import UUID

from pydantic import BaseModel


class Artist(BaseModel):
    id: UUID
    name: str
    description: str


class Relationship(BaseModel):
    artist: Artist
    label: str


class ReleaseGroup(BaseModel):
    id: UUID
    title: str
    kind: str
    date: str
    artists: list[Artist]


class Discography(BaseModel):
    artist: Artist
    relationships: list[Relationship]
    groups: list[ReleaseGroup]
    total: int


class Recording(BaseModel):
    id: UUID
    title: str
    artists: list[Artist]


class Edition(BaseModel):
    id: UUID
    title: str
    date: str
    country: str
    labels: list[str]
    recordings: list[Recording]


class Editions(BaseModel):
    releases: list[Edition]
    total: int


class CreditSource(BaseModel):
    id: UUID
    title: str
    credits: list[Relationship]


class RecordingCredits(BaseModel):
    recording: CreditSource
    works: list[CreditSource]
