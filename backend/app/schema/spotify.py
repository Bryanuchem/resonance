from pydantic import BaseModel, Field


class SpotifyStatus(BaseModel):
    configured: bool
    connected: bool
    can_control: bool = False
    can_read_playback: bool = False
    can_use_library: bool = False
    can_publish: bool = False


class SpotifyToken(BaseModel):
    access_token: str = Field(min_length=1)
    refresh_token: str | None = None
    expires_in: int = Field(gt=0)
    scope: str | None = None
