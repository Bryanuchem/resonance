# Observatory

Observatory compares one to six artists using the public tables on Kworb. The backend reads the tables on demand and keeps a bounded in-memory cache for 15 minutes. The room needs network access to Kworb.

## Kworb views

| View | What the filters answer | Source coverage |
| --- | --- | --- |
| Catalogue snapshot | Which songs and album editions have the most cumulative streams in the latest published snapshot? | Per-artist Kworb song and album tables. Each table shows its own source date. |
| Catalogue snapshot with a song release year | Which matched lead-artist songs on Kworb’s release-year list have the most cumulative streams today? | The ranked release-year list is limited. Matches use the published artist and title, allowing an unambiguous trailing feature credit. Album rankings have no release-year coverage. |
| Chart history | How many streams were observed for the artist’s charted songs during this window? | Every dated track history linked from the artist’s Kworb table for the selected market. Changing dates keeps the track set fixed. The dashboard reports indexing coverage and still ranks only the top ten songs on screen. |
| Imported stream history | Which songs and albums earned the most streams during the selected dates and release year? | Daily, non-cumulative rows from a local historical export. The chart and song total use song rows. Album ranks use separately supplied album rows. |

First-time chart indexing runs sequentially in the background and can take several minutes for large catalogues. Parsed histories are cached locally under `data/kworb-chart`. Subsequent date changes reuse the indexed histories. If Kworb requests fail, the dashboard reports partial coverage.

Chart history rolls up stream observations by published chart date. Weekly records count as published on that date. Daily and weekly values are queried separately. Gaps indicate missing observations, which includes off-chart dates or unavailable historical coverage. Album editions, featured releases, and shared tracks can appear in more than one selected artist’s catalogue. Figures from different artists should not be added together as a deduplicated total.

The dashboard shows observed streams, songs with observations, lead streams, and featured streams. Chart history uses Kworb’s asterisk to identify a featured credit. Catalogue snapshots use Kworb’s published lead and featured totals. When a selected range spans multiple years, each yearly ranking counts chart observations within that year and the selected range. A partial year uses only the selected dates.

Historic catalogue-wide song and album stream totals require dated catalogue snapshots. The room displays the latest snapshot and published chart history as distinct metrics.

## Load dated streams

Place a UTF-8 CSV at `data/observatory-stream-history.csv`. Use one global count per day, artist, and item. The counts should be the streams earned on the date in UTC. The file is read on demand and stays local.

```csv
date,artist_id,item_type,item_id,title,streams,release_year
2023-01-01,artist-spotify-id,song,song-id,Song title,120,2022
2023-01-01,artist-spotify-id,album,album-id,Album title,300,2022
```

Use Spotify artist IDs matching the search results and independent IDs for songs and albums within the export. Release year can be blank when unknown. Do not add song counts to album counts because streams can overlap. The example above is fictional. Spotify for Artists documents song-stream CSV exports for managed artists. Other artists and complete album history need a source with the relevant coverage and access.

[Spotify for Artists export guide](https://support.spotify.com/in-en/artists/article/exporting-data/) · [Spotify chart methodology](https://support.spotify.com/ve-en/artists/article/understanding-spotify-charts/)

[Kworb Spotify tables](https://kworb.net/spotify/) · [Kworb release-year example](https://kworb.net/spotify/songs_2023.html) · [Kworb methodology and FAQ](https://kworb.net/faq.html)

## Local ListenBrainz index

The experimental ListenBrainz adapter remains available through the original local API. Its counts measure community listens, while the Observatory screen uses Kworb.

### Build the index

1. Download a ListenBrainz listens dump or select the shards you need from an already extracted dump. Use the `.listens` JSON Lines files from the listens archive. Each full dump is a replacement snapshot. Use files from one snapshot to avoid counting the same events twice.
2. Install the backend requirements in the project virtual environment.
3. Build the index from the repository root. Pass one or more shard paths.

```powershell
.\.venv\Scripts\python scripts/build_observatory_dataset.py path/to/0.listens path/to/1.listens
```

The command writes `data/observatory.parquet` atomically. Set `--output` and `RESONANCE_OBSERVATORY_DATASET` together to use a different location. Docker reads the default file from the host data directory. Refresh Observatory after replacing the file. Raw shards and caches belong in an ignored directory such as `data/`.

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
