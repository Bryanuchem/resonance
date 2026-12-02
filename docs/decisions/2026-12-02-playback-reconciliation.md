# Reconciling Spotify playback

## Context

A Spotify Player API acknowledgement can arrive before a device reflects a command. Responses can also arrive out of order while a user changes volume, seeks, or switches tracks.

## Decision

Keep the last device snapshot visible while sending a command. Preview explicit play, pause, seek, and volume changes locally. Resolve each preview against a newer matching Spotify snapshot, or discard it after a bounded confirmation interval. Roll back failed requests. Device selection, shuffle, repeat and the currently playing track use device snapshots as the source of truth. Fetch more frequently after a command, near a track boundary, or during an interlude. Return to ordinary polling once conditions settle.

A shared backend Retry-After window gates Spotify traffic for the player and drawer. Drawer requests abort when the user changes search or closes the drawer. Queue metadata is transient. Resonance can warm the next cover without showing it until Spotify confirms the track.

## Trade-off

The player remains responsive and avoids displaying a predicted track that Spotify might skip. Provider delays or restrictions can still leave a confirmation pending for several seconds. The consent flow uses Authorization Code with PKCE. Spotify tokens remain server-side, with a fixed 24-hour local session in the system credential store where available and an in-process fallback elsewhere.
