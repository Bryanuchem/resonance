import httpx

from app.constants.spotify import SPOTIFY_PLAYER_URL
from app.schema.listening_room import NowPlaying, PlaybackCommand, PlaybackDevice, Track
from app.service.spotify import (
    SpotifyDisconnected,
    SpotifyUnavailable,
    can_control_playback,
    can_read_playback_state,
    get_session,
    get_retry_after,
    spotify_request,
)

PLAYBACK_METHODS = {
    "play": "PUT",
    "pause": "PUT",
    "next": "POST",
    "previous": "POST",
    "seek": "PUT",
    "volume": "PUT",
    "shuffle": "PUT",
    "repeat": "PUT",
    "queue": "POST",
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
        progress_ms=47_000,
        duration_ms=213_000,
        volume_percent=65,
        track=Track(
            title="After the Rain",
            artist="The Lantern Hours",
            artists=["The Lantern Hours"],
            album="Blue Windows",
        ),
    )


async def fetch_playback(session_id: str | None) -> httpx.Response:
    if can_read_playback_state(session_id):
        return await spotify_request(session_id, "GET", SPOTIFY_PLAYER_URL)

    return await spotify_request(
        session_id,
        "GET",
        f"{SPOTIFY_PLAYER_URL}/currently-playing",
    )


async def control_playback(
    session_id: str | None,
    action: PlaybackCommand,
    params: dict[str, int | str] | None = None,
) -> None:
    url = str(httpx.URL(f"{SPOTIFY_PLAYER_URL}/{action}", params=params))
    await player_command(session_id, PLAYBACK_METHODS[action], url)


async def player_command(
    session_id: str | None,
    method: str,
    url: str,
    body: dict | None = None,
) -> None:
    if not get_session(session_id):
        raise PlaybackCommandError(401, "Connect Spotify to control playback.")

    if not can_control_playback(session_id):
        raise PlaybackCommandError(403, "Enable Spotify controls to grant playback access.")

    try:
        if body is None:
            response = await spotify_request(session_id, method, url)
        else:
            response = await spotify_request(session_id, method, url, body=body)
    except SpotifyDisconnected:
        raise PlaybackCommandError(401, "Reconnect Spotify to control playback.") from None
    except (SpotifyUnavailable, httpx.HTTPError):
        raise PlaybackCommandError(502, "Spotify did not confirm the playback command.") from None

    if response.is_success:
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
    device = playback.get("device") or {}
    volume = None
    if device.get("supports_volume") is not False and device.get("is_active") is not False:
        volume = device.get("volume_percent")
    metadata = playback_metadata(playback, device)

    if not item or playback.get("currently_playing_type") != "track":
        if playback.get("is_playing"):
            return NowPlaying(
                mode="spotify",
                status="interlude",
                message="Spotify is playing audio without track details.",
                volume_percent=volume,
                **metadata,
            )

        return NowPlaying(
            mode="spotify",
            status="idle",
            message="Start a track on a Spotify device to see it here.",
            volume_percent=volume,
            **metadata,
        )

    return NowPlaying(
        mode="spotify",
        status="playing" if playback.get("is_playing") else "paused",
        progress_ms=playback.get("progress_ms"),
        duration_ms=item.get("duration_ms"),
        volume_percent=volume,
        track=parse_track(item),
        **metadata,
    )


def playback_metadata(playback: dict, device: dict) -> dict:
    actions = playback.get("actions") or {}
    restrictions = actions.get("disallows") or actions
    context = playback.get("context") or {}
    context_uri = context.get("uri") or ""
    return {
        "device": PlaybackDevice.model_validate(device) if device.get("name") else None,
        "shuffle": playback.get("shuffle_state"),
        "repeat": playback.get("repeat_state"),
        "disallowed": [action for action, denied in restrictions.items() if denied is True],
        "dj": context.get("type") == "dj" or context_uri.startswith("spotify:dj:"),
    }


def parse_track(item: dict) -> Track:
    album = item.get("album") or {}
    images = album.get("images") or []
    artists = [
        artist["name"] for artist in item.get("artists", []) if artist.get("name")
    ]
    return Track(
        title=item["name"],
        artist=", ".join(artists) or "Unknown artist",
        artists=artists,
        album=album.get("name") or "Unknown album",
        artwork_url=images[0].get("url") if images else None,
        spotify_url=(item.get("external_urls") or {}).get("spotify"),
        uri=item.get("uri"),
        album_url=(album.get("external_urls") or {}).get("spotify"),
        artist_url=((item.get("artists") or [{}])[0].get("external_urls") or {}).get("spotify"),
    )


async def upcoming_track(session_id: str | None) -> Track | None:
    if not get_session(session_id):
        return None

    try:
        response = await spotify_request(session_id, "GET", f"{SPOTIFY_PLAYER_URL}/queue")
        if response.status_code != 200:
            return None

        queue = response.json().get("queue") or []
        if queue and queue[0].get("type") == "track":
            return parse_track(queue[0])
    except (SpotifyDisconnected, SpotifyUnavailable, httpx.HTTPError,
            ValueError, TypeError, KeyError, AttributeError):
        return None

    return None


async def spotify_now_playing(
    session_id: str | None,
    reconcile_resume: bool = False,
) -> NowPlaying:
    try:
        response = await fetch_playback(session_id)
        playback = parse_playback(response)
        if reconcile_resume and playback.status == "paused" and can_read_playback_state(session_id):
            return await reconcile_playback_resume(session_id, response, playback)
        return playback
    except SpotifyDisconnected:
        return NowPlaying(mode="spotify", status="disconnected")
    except (SpotifyUnavailable, httpx.HTTPError, ValueError, TypeError, KeyError, AttributeError):
        return NowPlaying(
            mode="spotify",
            status="unavailable",
            message="Spotify playback is temporarily unavailable.",
        )


async def reconcile_playback_resume(
    session_id: str | None,
    response: httpx.Response,
    playback: NowPlaying,
) -> NowPlaying:
    try:
        current = await spotify_request(session_id, "GET", f"{SPOTIFY_PLAYER_URL}/currently-playing")
        if current.status_code != 200:
            return playback

        current_state = current.json()
        current_track = current_state.get("item") or {}
        sampled_at = response.json().get("timestamp")
        current_at = current_state.get("timestamp")
        if (
            current_state.get("is_playing") is True
            and playback.track
            and playback.track.uri
            and current_track.get("uri") == playback.track.uri
            and isinstance(sampled_at, int)
            and isinstance(current_at, int)
            and current_at > sampled_at
        ):
            return playback.model_copy(update={
                "status": "playing",
                "progress_ms": current_state.get("progress_ms"),
            })
    except (SpotifyDisconnected, SpotifyUnavailable, httpx.HTTPError, ValueError, AttributeError):
        return playback

    return playback
