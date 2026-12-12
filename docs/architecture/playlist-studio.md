# Playlist Studio

Open **Playlist Studio** and try the fictional *After hours* draft. Move a track with the arrows or drag it onto another position. The ••• menu adds a section or transition note, holds a track for later, or removes it. Repeated songs are marked and imports keep their order.

## Drafts and versions

**New draft** starts a local sequence. Click the title to rename it. Add a song directly or hold it as a candidate. **Save version** captures the title, order, notes and candidates together. **Compare** shows another version or a second draft of the same kind alongside your sequence. Restore a version, then use Undo to return to the order you had before restoring.

Local drafts and saved versions stay in this browser for this app address. Export a draft as JSON to back it up and import the file as a separate copy. Delete draft removes it and its saved versions. The most recent 50 edits per draft can be undone during this visit. If another tab saves changes, export your working draft and reload before continuing.

## Spotify

Use the Spotify tab to start a separate draft from search, liked tracks or an accessible playlist. Import reads each page into a new sequence, counts unavailable items and leaves existing drafts intact if a request fails. Opening an existing playlist never edits it in place. The play button requests playback on your active device.

Spotify drafts, including notes and versions, stay in page memory and are excluded from JSON and browser storage. Publish before navigating away to keep a sequence on Spotify. Only the name and ordered Spotify track references are sent for publication. Notes and candidates stay in the editor. See the [Spotify developer terms](https://developer.spotify.com/terms) and [attribution policy](https://developer.spotify.com/policy).

## Creating a private copy

The editor checks for private playlist access before showing the final sequence. Reconnect in a separate tab if an older Spotify session lacks that permission. Cancelling the review leaves the account unchanged.

After confirmation, the server [creates a private playlist](https://developer.spotify.com/personal/documentation/web-api/reference/create-playlist) and [appends ordered track URIs](https://developer.spotify.com/personal/documentation/web-api/reference/add-items-to-playlist) in batches of up to 100. Each confirmed batch counts toward the result. If an append fails, open the partial copy and check it before creating another. The server never retries an uncertain write automatically.

## Checks

From `frontend` run `node --experimental-strip-types --test tests/playlist-studio.test.mjs` and `npm run test:browser -- playlist-studio`. The browser tests use fictional API responses.
