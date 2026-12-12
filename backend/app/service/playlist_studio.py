import re

from app.constants.spotify import SPOTIFY_PLAYLIST_READ, SPOTIFY_PLAYLIST_WRITE
from app.schema.playlist_studio import (
    TRACK_PATTERN,
    PlaylistPage,
    PrivatePlaylist,
    PublishedPlaylist,
)
from app.service.listening_room import PlaybackCommandError
from app.service.music import music_request, parse_item


async def playlist_page(session_id: str | None, uri: str, offset: int) -> PlaylistPage:
    playlist_id = uri.rsplit(":", 1)[-1]
    page = await music_request(
        session_id,
        "GET",
        f"/playlists/{playlist_id}/items",
        scope=SPOTIFY_PLAYLIST_READ,
        params={"limit": 50, "offset": offset},
    )
    if not isinstance(page, dict) or not isinstance(page.get("items"), list):
        raise PlaybackCommandError(502, "Spotify did not return the playlist items.")

    entries = page["items"]
    if not entries and page.get("next"):
        raise PlaybackCommandError(502, "Spotify returned an incomplete playlist page.")

    tracks = []
    for entry in entries:
        if not isinstance(entry, dict) or entry.get("is_local"):
            continue
        item = parse_item(entry.get("item") or entry.get("track"))
        if item and item.playable and item.kind == "track" and re.fullmatch(TRACK_PATTERN, item.uri or ""):
            tracks.append(item)

    return PlaylistPage(
        items=tracks,
        skipped=len(entries) - len(tracks),
        next_offset=offset + len(entries) if page.get("next") else None,
    )


async def publish_playlist(session_id: str | None, draft: PrivatePlaylist) -> PublishedPlaylist:
    # A new private copy keeps the source intact even if an append fails.
    created = await music_request(
        session_id,
        "POST",
        "/me/playlists",
        scope=SPOTIFY_PLAYLIST_WRITE,
        body={"name": draft.name, "public": False},
    )
    playlist_id = created.get("id") if isinstance(created, dict) else None
    if not isinstance(playlist_id, str) or not re.fullmatch(r"[A-Za-z0-9]{22}", playlist_id):
        raise PlaybackCommandError(502, "Check Spotify for a new playlist before trying again.")

    result = PublishedPlaylist(
        url=f"https://open.spotify.com/playlist/{playlist_id}",
        confirmed_tracks=0,
    )
    for offset in range(0, len(draft.uris), 100):
        batch = draft.uris[offset:offset + 100]
        try:
            added = await music_request(
                session_id,
                "POST",
                f"/playlists/{playlist_id}/items",
                scope=SPOTIFY_PLAYLIST_WRITE,
                body={"uris": batch},
            )
        except PlaybackCommandError as error:
            result.issue = str(error)
            break
        if not isinstance(added, dict) or not added.get("snapshot_id"):
            result.issue = "Spotify did not confirm the last batch."
            break
        result.confirmed_tracks += len(batch)
    return result
