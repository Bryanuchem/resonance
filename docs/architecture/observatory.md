# Observatory

The default dashboard compares up to six fictional artists without credentials or outbound provider requests. Search for Morrowfield or Hollow Coast, add both, and apply the 2023 or 2024 release filter. The song and album snapshots are dated November 30, 2026. The fixtures include year-only, year-month, day-precision and unknown song release dates.

The fictional catalogue also shows a monthly stream comparison for the previous calendar year. It uses the same fictional daily rows as Imported stream history and respects the selected artists and applied song release year. Catalogue ranking order does not affect monthly totals. Live catalogue snapshots contain point-in-time figures. Use Imported stream history for a line chart based on a real dated export.

The opening screen identifies the active source. Choose **Compare Morrowfield and Hollow Coast** to open a two-artist demo in one step. When switching sources, selections stay visible and any artists missing from the new source are named separately. A missing match contributes no value to a comparison.

| View | What it measures |
| --- | --- |
| Catalogue snapshot | Cumulative song and album counts from their respective snapshot dates. Daily figures describe the snapshot's daily count. |
| Song release year | Cumulative counts for matching songs. Undated tracks still appear in the unfiltered catalogue. Filtering excludes them and does not rank albums without album release metadata. |
| Imported stream history | Daily counts earned in an explicit UTC date range from an authorized local CSV. The optional release-year filter uses source metadata independently of the activity range. |
| Chart history, backend only | Published Top 200 eligible streams for the selected market, dates and daily or weekly chart. Off-chart periods and missing observations are unknown. |
| Experimental ListenBrainz, backend only | Community sample listens from a local index. |

A shared recording can appear in multiple artists' catalogues. Lead and featured totals are per artist. Song totals and album rankings may overlap. Add neither across scopes to produce a global total.

Filtered daily counts sum all matching songs before applying the visible row limit. If any daily value is missing, the filtered daily total is unavailable. A lead/featured share is shown only when both totals are known.

## Finding artists

In an authorized live catalogue, artist search checks Kworb's rankings and artist directory first. If both miss, a connected session can look up the name in Spotify. Up to five Spotify IDs are checked for a matching Kworb song catalogue. The artist search never substitutes Spotify popularity for stream counts.

Paste a full Spotify artist URL or artist URI to bypass name search and check that ID directly, even during a Spotify cooldown. Expired sessions and upstream failures are reported separately from an empty result. When a provider supplies a retry delay the search shows the corresponding local time. Imported stream history searches its own artist names independently.

## Provider access

Reviewed December 3, 2026. Kworb's FAQ invites readers to graph its data. Its robots file allowed paths for all agents on the review date. Neither document establishes permission for this application's automated collection, caching and public redistribution as a combined workflow. Spotify's Developer Terms limit storage and local caching and require keeping displayed content current and deleting older data. The Developer Policy separately governs permitted app uses and attribution. This review did not establish permission for the live combined workflow.

The public demo uses fictional data. Live Kworb access, including the backend chart route, is gated behind `RESONANCE_OBSERVATORY_LIVE_PROVIDERS=approved`. Set it only in an environment where the operator has established authorization for this workflow and put the applicable attribution, retention and deletion rules in place. Connecting Spotify alone does not enable live Observatory access. Observatory no longer fetches unauthenticated Spotify track HTML. The Listening Room integration is independent.

Raw provider tables, local Spotify caches, historical exports and credentials belong outside Git. The MIT licence covers the repository code. For an authorized installation, retain only permitted temporary caches. Removing the appropriate cached dates from the local data directory discards Observatory's release metadata. This close-out did not approve live use or establish a universal provider retention period.

[Kworb FAQ](https://kworb.net/faq.html) · [Kworb robots directives](https://kworb.net/robots.txt) · [Spotify Developer Terms](https://developer.spotify.com/terms) · [Spotify Developer Policy](https://developer.spotify.com/policy)

## Release resolution and coverage

For authorized live lookup, Resonance checks the exact Spotify track ID, takes its ISRC, and searches available editions with that same recording identifier. Title similarity alone cannot establish a match. The date means the earliest verified available Spotify edition returned for the recording. The earliest known Spotify edition and a recording's original release date can differ. Source year-only and year-month precision are preserved, and either is sufficient for the year filter.

Reviewed local dates and API-verified recording dates live in separate files. A connected lookup can upgrade an edition-only observation without treating it as cross-edition verification. Invalid cache entries are skipped. Recording dates are written atomically, and the backend schedules at most four queued or in-flight release tasks at a time. Polling advances the remaining work. The UI separates checked counts, verified dates and unresolved tracks, and keeps partial results usable. Spotify's long cooldown survives restarts and resumes on a later refresh, or from the open comparison when its retry time arrives. Rejected tokens stop new lookups until the connection is refreshed.

Backend chart indexing keeps daily and weekly observations separate and uses all candidate track links for the selected market. Song rankings show at most ten entries. The count of indexed pages is distinct from tracks and dates with observations. Historical monthly listeners and comprehensive catalogue-wide historical streaming statistics are deferred pending authorized sources.

## Load dated streams

Without a local export, **Imported stream history** opens a fictional, song-only
history for the previous calendar year. It uses the same date and release-year
filters as CSV imports. Hollow Coast has a deliberate gap in May to demonstrate
missing observations. Adding a local export replaces the fictional data in
this view.

Place a UTF-8 CSV at `data/observatory-stream-history.csv` and select **Imported stream history**. Artist search in that view reads the local CSV. An optional `artist_name` column supplies display names, and the fallback label is the artist ID. Dates are UTC and counts are non-cumulative. The import rejects invalid rows and duplicate date, artist, type and item keys.

```csv
date,artist_id,item_type,item_id,title,streams,release_year,artist_name
2024-04-01,morrowfield,song,paper-moons,Paper Moons,120,2023,Morrowfield
2024-04-01,morrowfield,album,tidal-maps,Tidal Maps,300,2023,Morrowfield
```

Use independent item IDs for songs and albums. Release year can be blank when unknown. Only import data you have permission to use. The chart and song totals use song rows and the album rankings use separate album rows.

## Local ListenBrainz index

The experimental ListenBrainz adapter remains available through the original local API. Its counts measure community listens, while the main dashboard opens on the fictional catalogue.

### Build the index

1. Download a ListenBrainz listens dump or select the shards you need from an already extracted dump. Use the `.listens` JSON Lines files from the listens archive. Each full dump is a replacement snapshot. Use files from one snapshot to avoid counting the same events twice.
2. Install the backend requirements in the project virtual environment.
3. Build the index from the repository root. Pass one or more shard paths.

```powershell
.\.venv\Scripts\python scripts/build_observatory_dataset.py path/to/0.listens path/to/1.listens
```

The command writes `data/observatory.parquet` atomically. Set `--output` and `RESONANCE_OBSERVATORY_DATASET` together to use a different location. Docker reads the default file from the host data directory. Query the experimental local API after replacing the file. Raw shards and caches belong in an ignored directory such as `data/`.

For a small, artist-filtered dataset, add `--artist <artist-MBID>` for each artist and `--musicbrainz` to look up first-release years and album groups. The importer caches the responses beside the output and spaces requests by at least 1.1 seconds. For large imports, pass existing MusicBrainz-derived metadata CSVs:

| Option | Required CSV headers |
| --- | --- |
| `--recordings` | `recording_id,release_year` |
| `--albums` | `release_id,album_id,album_name,release_year` |

Use recording MBIDs for songs and release-group MBIDs for album IDs. The album CSV should contain album groups only. A release without known album metadata is excluded from the album ranking. A recording with an unknown first-release year still contributes to all-years totals. Optional `--start` and `--end` restrict what the index contains.

[ListenBrainz dump format](https://listenbrainz.readthedocs.io/en/latest/users/listenbrainz-dumps.html) · [ListenBrainz downloads and CC0 terms](https://listenbrainz.org/download/) · [MusicBrainz API](https://musicbrainz.org/doc/MusicBrainz_API)

### Read the results

- Listening dates filter the activity window in UTC. The independent first release year filters recordings for the trend and song rankings, and release groups for album rankings.
- The trend counts each mapped listen once per credited artist. A collaboration can appear for every selected credited artist. Summing those artist totals would count shared listens more than once.
- Rankings group songs by recording and album editions by release group. Missing mappings reduce coverage. The first and last indexed dates are observed bounds, and gaps in the chart indicate missing observations for those filters.
- Search only returns artists present in the index. Exported listener identities are discarded. Counts describe the indexed ListenBrainz sample, with scope determined by the selected dump shards and import options.
