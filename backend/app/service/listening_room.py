import httpx

from app.constants.spotify import SPOTIFY_PLAYER_URL
from app.schema.listening_room import NowPlaying, PlaybackAction, Track
from app.service.spotify import (
    SpotifyDisconnected,
    SpotifyUnavailable,
    can_control_playback,
    get_session,
    spotify_request,
)

PLAYBACK_METHODS = {
    "play": "PUT",
    "pause": "PUT",
    "next": "POST",
    "previous": "POST",
}


class PlaybackCommandError(Exception):
    def __init__(
        self,
        status_code: int,
        message: str,
        retry_after: int | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.retry_after = retry_after


def demo_now_playing() -> NowPlaying:
    return NowPlaying(
        mode="demo",
        status="playing",
        track=Track(
            title="After the Rain",
            artist="The Lantern Hours",
            album="Blue Windows",
        ),
    )


async def fetch_playback(session_id: str | None) -> httpx.Response:
    return await spotify_request(
        session_id,
        "GET",
        f"{SPOTIFY_PLAYER_URL}/currently-playing",
    )


def get_retry_after(response: httpx.Response) -> int:
    try:
        return max(1, int(response.headers.get("Retry-After", "30")))
    except ValueError:
        return 30


async def control_playback(session_id: str | None, action: PlaybackAction) -> None:
    if not get_session(session_id):
        raise PlaybackCommandError(401, "Connect Spotify to control playback.")

    if not can_control_playback(session_id):
        raise PlaybackCommandError(403, "Enable Spotify controls to grant playback access.")

    try:
        response = await spotify_request(
            session_id,
            PLAYBACK_METHODS[action],
            f"{SPOTIFY_PLAYER_URL}/{action}",
        )
    except SpotifyDisconnected:
        raise PlaybackCommandError(401, "Reconnect Spotify to control playback.") from None
    except (SpotifyUnavailable, httpx.HTTPError):
        raise PlaybackCommandError(502, "Spotify did not confirm the playback command.") from None

    if response.status_code == 204:
        return

    if response.status_code == 404:
        raise PlaybackCommandError(409, "Open Spotify and start playback on a device first.")

    if response.status_code == 403:
        raise PlaybackCommandError(
            403,
            "Spotify denied this action. Check Premium and whether the device supports it.",
        )

    if response.status_code == 429:
        raise PlaybackCommandError(
            429,
            "Spotify is limiting requests. Try again in a moment.",
            get_retry_after(response),
        )

    raise PlaybackCommandError(502, "Spotify did not confirm the playback command.")


def parse_playback(response: httpx.Response) -> NowPlaying:
    if response.status_code == 204:
        return NowPlaying(mode="spotify", status="idle")

    if response.status_code == 429:
        return NowPlaying(
            mode="spotify",
            status="unavailable",
            message="Spotify is limiting requests. Try again in a moment.",
            retry_after_seconds=get_retry_after(response),
        )

    if response.status_code == 403:
        return NowPlaying(
            mode="spotify",
            status="unavailable",
            message="Spotify denied access. Check the app's development access.",
        )

    response.raise_for_status()
    playback = response.json()
    item = playback.get("item")

    if not item or playback.get("currently_playing_type") != "track":
        return NowPlaying(
            mode="spotify",
            status="idle",
            message="Start a track on a Spotify device to see it here.",
        )

    album = item.get("album") or {}
    images = album.get("images") or []
    artists = ", ".join(
        artist["name"] for artist in item.get("artists", []) if artist.get("name")
    )
    return NowPlaying(
        mode="spotify",
        status="playing" if playback.get("is_playing") else "paused",
        track=Track(
            title=item["name"],
            artist=artists or "Unknown artist",
            album=album.get("name") or "Unknown album",
            artwork_url=images[0].get("url") if images else None,
            spotify_url=(item.get("external_urls") or {}).get("spotify"),
        ),
    )


async def spotify_now_playing(session_id: str | None) -> NowPlaying:
    try:
        return parse_playback(await fetch_playback(session_id))
    except SpotifyDisconnected:
        return NowPlaying(mode="spotify", status="disconnected")
    except (SpotifyUnavailable, httpx.HTTPError, ValueError, TypeError, KeyError, AttributeError):
        return NowPlaying(
            mode="spotify",
            status="unavailable",
            message="Spotify playback is temporarily unavailable.",
        )
