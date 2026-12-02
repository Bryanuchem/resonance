# Listening Room completion pass

The Listening Room adds Spotify search, playlists, liked tracks, recent plays, the queue and device selection in one collapsible drawer. The same playback deck runs in the room and fullscreen. Shuffle and repeat follow confirmed Spotify state. Device transfer checks that the destination is still available. The credential-free demo can select fictional tracks and simulate seek and volume.

Spotify Development Mode limits search pages and can restrict library and device operations. The implementation uses the current generic library endpoints for save and unsave. The UI reports provider restrictions and keeps the rest of the room usable. See the [playback reconciliation decision](../decisions/2026-12-02-playback-reconciliation.md).

## Evidence

The test suites cover request mapping, source and scope guards, session restoration, artist credits, and optimistic playback reconciliation. The browser suite uses a fictional Spotify fixture to exercise the drawer and playback controls. The captured demo uses original CSS artwork, fictional music, and no audio.

## Live checks

The unified consent enabled live search, playlists, liked tracks, and recent plays. Queue and device reads worked. Spotify reported an empty queue, one active device, and restricted Shuffle and Repeat in the checked context. Live seek and volume were checked, and a pause at 1:20 resumed to 1:25 and then 1:28. Next and a double press on Previous updated the track title, artwork, and seek position in both directions. Device transfer, adding to queue, and save/remove were exercised with the browser fixture. No second eligible device was available for live transfer.

## Gallery

[Cinema](listening-room/cinema.png) · [Vinyl](listening-room/vinyl.png) · [Minimal](listening-room/minimal.png) · [Ambient](listening-room/ambient.png) · [Desktop](listening-room/desktop.png) · [Fullscreen](listening-room/fullscreen.png)

[Demo video](listening-room/demo.mp4) · [Preview GIF](listening-room/preview.gif)
