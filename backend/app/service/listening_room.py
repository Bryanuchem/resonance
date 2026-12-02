import httpx

from app.constants.spotify import SPOTIFY_NOW_PLAYING_URL
from app.schema.listening_room import NowPlaying, Track
from app.service.spotify import (
    SpotifyDisconnected,
    SpotifyUnavailable,
    disconnect,
    get_access_token,
)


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
    access_token = await get_access_token(session_id)

    async with httpx.AsyncClient(timeout=10) as client:
        response = await client.get(
            SPOTIFY_NOW_PLAYING_URL,
            headers={"Authorization": f"Bearer {access_token}"},
        )
        if response.status_code != 401:
            return response

        access_token = await get_access_token(session_id, rejected_token=access_token)
        return await client.get(
            SPOTIFY_NOW_PLAYING_URL,
            headers={"Authorization": f"Bearer {access_token}"},
        )


def parse_playback(response: httpx.Response) -> NowPlaying:
    if response.status_code == 204:
        return NowPlaying(mode="spotify", status="idle")

    if response.status_code == 429:
        try:
            retry_after = max(1, int(response.headers.get("Retry-After", "30")))
        except ValueError:
            retry_after = 30

        return NowPlaying(
            mode="spotify",
            status="unavailable",
            message="Spotify is limiting requests. Try again in a moment.",
            retry_after_seconds=retry_after,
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
        response = await fetch_playback(session_id)
        if response.status_code == 401:
            disconnect(session_id)
            raise SpotifyDisconnected

        return parse_playback(response)
    except SpotifyDisconnected:
        return NowPlaying(mode="spotify", status="disconnected")
    except (SpotifyUnavailable, httpx.HTTPError, ValueError, TypeError, KeyError, AttributeError):
        return NowPlaying(
            mode="spotify",
            status="unavailable",
            message="Spotify playback is temporarily unavailable.",
        )
