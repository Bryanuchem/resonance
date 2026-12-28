# Playlist Studio

Open **Playlist Studio** and try the fictional *After hours* draft. The library shows local drafts and temporary Spotify drafts side by side, but their storage and comparisons remain separate. Open a card to switch arrangements, rename it in the hero, or duplicate it into an independent copy.

## Sequence and candidate shelf

- The section map is a navigable overview of the actual sequence, split into contiguous sections. Section totals and playlist duration count known durations only; `+ unknown` means some tracks have no duration. The local demo is fictional and silent. A local track's duration may be entered or edited manually. Spotify duration is read directly from track metadata when supplied; a missing value is not estimated.
- Drag a track card above or below another card to insert it there. Arrow controls give a keyboard/touch alternative. Select several tracks to move them one position, assign or move them into a section, or hold them together. Moving into another section adopts that section's label. Assign a section and a transition note with the track's edit menu.
- Search candidates by title, artist or note. Choose a precise insertion position with the shelf selector or drop a candidate on a sequence card. Repeated recordings require explicit confirmation when added; intentional repeats remain distinct. Spotify search and liked tracks can be added or held as candidates.
- The audition desk follows the selected track and its next neighbor in draft order. Previous and next buttons change inspection only. Local drafts are metadata-only, so playback commands are unavailable. For Spotify drafts, **Play track** and **Play two tracks** explicitly request ordinary playback on the active Spotify device (the latter sends exactly two ordered track URIs). **Pause Spotify** requests a pause. The UI reports the request, not verified playback; device state, shuffle and repeat may affect the actual order. No clips, crossfades, seeks, mixing, generated audio or automatic playback are performed.

## Drafts and versions

**New draft** starts a local sequence. **Save version** asks for a name and captures title, order, notes and candidates together; legacy unnamed versions remain usable. **Compare** shows a version or a second draft of the same source type against the current arrangement. Added, removed, moved and edited tracks are visible, including positions and intentional repeats. Restore is undoable.

Local drafts and saved versions stay in this browser for this app address; existing `resonance.studio.v1` data remains compatible. Export a draft as JSON to back it up and import the file as a separate local copy. Delete draft removes it and its saved versions. The most recent 50 edits per draft can be undone during this visit. If another tab saves changes, export your working draft and reload before continuing.

## Spotify

Use the Spotify tab to start a separate draft from search, liked tracks or an accessible playlist. Import reads each page into a new sequence, counts unavailable items and leaves existing drafts intact if a request fails. Opening an existing playlist never edits it in place.

Spotify drafts, including notes, duplicate drafts and versions, stay in page memory and are excluded from JSON and browser storage. A visible session notice and browser leave warning help prevent accidental loss. Publish before navigating away to keep a sequence on Spotify. Only the name and ordered Spotify track references are sent for publication. Notes and candidates stay in the editor. Spotify artwork is displayed without alteration and linked to the original content; no live Spotify data is used for demo captures. See the [Spotify developer terms](https://developer.spotify.com/terms) and [attribution policy](https://developer.spotify.com/policy).

## Creating a private copy

The editor checks for private playlist access before showing the final sequence. Reconnect in a separate tab if an older Spotify session lacks that permission. Cancelling the review leaves the account unchanged.

After confirmation, the server [creates a private playlist](https://developer.spotify.com/personal/documentation/web-api/reference/create-playlist) and [appends ordered track URIs](https://developer.spotify.com/personal/documentation/web-api/reference/add-items-to-playlist) in batches of up to 100. Each confirmed batch counts toward the result. If an append fails, open the partial copy and check it before creating another. The server never retries an uncertain write automatically.

## Checks

From `frontend` run `node --experimental-strip-types --test tests/playlist-studio.test.mjs` and `npm run test:browser -- playlist-studio`. Browser tests simulate Spotify responses and cover the local and temporary draft workflows; no true account writes are performed.

## Recording the local demo

For a portfolio demo, use a fresh browser context and open `/playlist-studio` without a connected Spotify account. The fictional *After hours* draft includes five tracks, three sections and three candidates. Record the actual UI:

1. Start on the draft header, section map and sequence (show duration and the candidate shelf).
2. Search for Blue Windows, choose “Before 2. Open Window”, then add it. Drag a track card to another position to show the sequence responding.
3. Save a named version (“Midnight edit”). Select two tracks, move them together into a section, and compare the changed arrangement against the saved version.
4. Restore the saved version, then inspect a neighboring track in the audition desk. Keep all fictional content silent.

Use a readable crop with no real provider tracks, private listening data, tokens, invented playback or actual publication. If recording a square video, scroll the real workspace or crop sequentially rather than shrinking the whole desktop into unreadable text.
