# Music Universe

Open **Music Universe** to explore a fictional artist network offline. Choose
Hollow Coast on the map, go back to Morrowfield, then open *Tidal Maps* to
expand **Recording & work credits** for *Paper Moons*. Follow Fern Atlas
from the producer credit or Nora Alder from the piano or writer credit.
**Open demo** resets the trail.
All demo names, releases and credits are synthetic.

## MusicBrainz search

Submit an artist name to query MusicBrainz. Pick a match using the supplied
description, country, type and ID. The artist link opens the full source page.
No Spotify credentials, listening history or local files go to MusicBrainz.

The map and keyboard-accessible list show six connections at a time. Teal marks
shared release-group credits. Lavender marks direct relationships without a
shared release-group credit. The list supplies the evidence for each connection.
Relationship names describe the link between two artists and do not imply its
direction. A shared credit alone cannot establish a production role or influence.

The discography groups editions under a common title. Years reflect the first
release dates supplied for those groups. Select a group to load its editions,
labels and recordings. Artist, release group, edition and recording links use
distinct MusicBrainz identifiers. Click a credited artist to explore further.

## Coverage and operation

- `GET /api/music-universe/artists?q=...` returns up to 12 search matches.
- `GET /api/music-universe/artists/{id}?offset=0` returns direct artist
  relationships and up to 100 release groups per page.
- `GET /api/music-universe/release-groups/{id}?offset=0` returns up to five
  editions at a time. Expand titles on demand to request track details.
- `GET /api/music-universe/recordings/{id}/credits` makes one lookup on demand
  when you open an individual recording’s credits. Roles and attributes come
  directly from MusicBrainz artist relationships. The recording and each
  performed work have separate source links. Track billing alone does not
  establish authorship or production, so missing roles remain empty.

Filters and shared credits cover loaded groups. The order of pages comes from
MusicBrainz. Load additional groups before drawing conclusions about an artist.
Coverage depends on community contributions. Missing credits stay absent.

Resonance identifies itself to the [MusicBrainz API](https://musicbrainz.org/doc/MusicBrainz_API).
One local API process serializes requests with a 1.1 second pause after each
request and keeps up to 64 responses in memory until eviction or restart.
Run one backend process to share this [rate limit](https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting).
The client displays provider errors and leaves the prior selection visible.
Live metadata remains subject to the [MusicBrainz data licenses](https://musicbrainz.org/doc/About/Data_License).
