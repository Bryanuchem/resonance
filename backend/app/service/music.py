from typing import Any

import httpx

from app.constants.spotify import (
    SPOTIFY_LIBRARY_READ,
    SPOTIFY_LIBRARY_WRITE,
    SPOTIFY_PLAYBACK_STATE_SCOPE,
    SPOTIFY_PLAYER_URL,
    SPOTIFY_PLAYLIST_READ,
    SPOTIFY_RECENT_READ,
)
from app.schema.listening_room import PlaybackDevice
from app.schema.music import MusicItem, MusicPage, MusicSource, SearchKind
from app.service.listening_room import PlaybackCommandError, player_command
from app.service.spotify import (
    SpotifyDisconnected,
    SpotifyUnavailable,
    get_session,
    get_retry_after,
    has_scope,
    spotify_request,
)

SPOTIFY_API = "https://api.spotify.com/v1"
PAGE_SIZE = 10


async def music_request(
    session_id: str | None,
    method: str,
    path: str,
    *,
    scope: str | None = None,
    params: dict | None = None,
    body: dict | None = None,
) -> Any:
    if not get_session(session_id):
        raise PlaybackCommandError(401, "Reconnect Spotify to continue.")
    if scope and not has_scope(session_id, scope):
        raise PlaybackCommandError(403, "Reconnect Spotify to grant access to this feature.")

    url = str(httpx.URL(f"{SPOTIFY_API}{path}", params=params))
    try:
        response = await spotify_request(session_id, method, url, body=body)
        if response.is_success:
            return response.json() if response.content else None
    except SpotifyDisconnected:
        raise PlaybackCommandError(401, "Reconnect Spotify to continue.") from None
    except (SpotifyUnavailable, httpx.HTTPError, ValueError):
        raise PlaybackCommandError(502, "Spotify is temporarily unavailable.") from None

    if response.status_code == 429:
        raise PlaybackCommandError(429, "Spotify is limiting requests.", get_retry_after(response))
    if response.status_code in (403, 404):
        raise PlaybackCommandError(
            response.status_code,
            "Spotify did not make this feature or item available for this account.",
        )

    raise PlaybackCommandError(502, "Spotify could not complete this request.")


def parse_item(item: dict | None) -> MusicItem | None:
    if not item or not item.get("name"):
        return None

    kind = item.get("type")
    if kind not in {"track", "album", "artist", "playlist", "episode"}:
        return None

    artists = " & ".join(
        artist["name"] for artist in item.get("artists") or [] if artist.get("name")
    )
    album = item.get("album") or {}
    images = item.get("images") or album.get("images") or []
    return MusicItem(
        title=item["name"],
        kind=kind,
        uri=item.get("uri"),
        subtitle=artists,
        url=(item.get("external_urls") or {}).get("spotify"),
        artwork_url=images[0].get("url") if images else None,
        duration_ms=item["duration_ms"] if kind == "track" and type(item.get("duration_ms")) is int
        and item["duration_ms"] > 0 else None,
        playable=(
            kind != "episode"
            and item.get("is_playable") is not False
            and not item.get("is_local")
            and not (item.get("restrictions") or {}).get("reason")
        ),
    )


async def browse_music(
    session_id: str | None,
    source: MusicSource,
    kind: SearchKind,
    query: str,
    offset: int,
    cursor: str | None,
) -> MusicPage:
    params = {"limit": PAGE_SIZE}
    scope = None

    if source == "search":
        if not query:
            return MusicPage()
        path = "/search"
        params.update(q=query, type=kind, offset=offset)
    elif source == "playlists":
        path, scope = "/me/playlists", SPOTIFY_PLAYLIST_READ
        params["offset"] = offset
    elif source == "liked":
        path, scope = "/me/tracks", SPOTIFY_LIBRARY_READ
        params["offset"] = offset
    else:
        path, scope = "/me/player/recently-played", SPOTIFY_RECENT_READ
        if cursor:
            params["before"] = cursor

    page = await music_request(session_id, "GET", path, scope=scope, params=params) or {}
    if source == "search":
        page = page.get(f"{kind}s") or {}

    entries = page.get("items") or []
    items = []
    for entry in entries:
        item = parse_item(entry.get("track") if source in ("liked", "recent") else entry)
        if item:
            items.append(item)

    return MusicPage(
        items=items,
        next_offset=offset + PAGE_SIZE if page.get("next") and source != "recent" else None,
        next_cursor=(page.get("cursors") or {}).get("before") if page.get("next") else None,
    )


async def devices(session_id: str | None) -> list[PlaybackDevice]:
    result = await music_request(
        session_id, "GET", "/me/player/devices", scope=SPOTIFY_PLAYBACK_STATE_SCOPE,
    )
    return [
        PlaybackDevice.model_validate(device)
        for device in (result or {}).get("devices", [])
        if device.get("name")
    ]


async def queue(session_id: str | None) -> list[MusicItem]:
    result = await music_request(session_id, "GET", "/me/player/queue")
    return [item for entry in (result or {}).get("queue", []) if (item := parse_item(entry))]


async def transfer(session_id: str | None, device_id: str) -> None:
    selected = next((device for device in await devices(session_id) if device.id == device_id), None)
    if selected is None or selected.is_restricted:
        raise PlaybackCommandError(409, "Refresh the device list and select an available device.")

    await player_command(session_id, "PUT", SPOTIFY_PLAYER_URL, {"device_ids": [device_id]})


async def play_music(session_id: str | None, uri: str, device_id: str | None) -> None:
    params = {"device_id": device_id} if device_id else None
    url = str(httpx.URL(f"{SPOTIFY_PLAYER_URL}/play", params=params))
    body = {"uris": [uri]} if uri.startswith("spotify:track:") else {"context_uri": uri}
    await player_command(session_id, "PUT", url, body)


async def is_saved(session_id: str | None, uri: str) -> bool:
    items = await music_request(
        session_id, "GET", "/me/library/contains",
        scope=SPOTIFY_LIBRARY_READ, params={"uris": uri},
    )
    if not isinstance(items, list) or len(items) != 1 or not isinstance(items[0], bool):
        raise PlaybackCommandError(502, "Spotify did not return the saved status for this track.")
    return items[0]


async def set_saved(session_id: str | None, uri: str, saved: bool) -> None:
    await music_request(
        session_id, "PUT" if saved else "DELETE", "/me/library",
        scope=SPOTIFY_LIBRARY_WRITE, params={"uris": uri},
    )


async def play_sequence(session_id: str | None, uris: list[str]) -> None:
    await player_command(session_id, "PUT", f"{SPOTIFY_PLAYER_URL}/play", {"uris": uris})
