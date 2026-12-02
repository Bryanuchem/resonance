# Observatory

Observatory compares one to six artists using the public tables on Kworb. The backend reads the tables on demand and keeps a bounded in-memory cache for 15 minutes. The room needs network access to Kworb.

## Kworb views

| View | What the filters answer | Source coverage |
| --- | --- | --- |
| Catalogue snapshot | Which songs and album editions have the most cumulative streams in the latest published snapshot? | Per-artist Kworb song and album tables. Each table shows its own source date. |
| Catalogue snapshot with a song release year | Which matched lead-artist songs on Kworb’s release-year list have the most cumulative streams today? | The ranked release-year list is limited. Matches use the published artist and title, allowing an unambiguous trailing feature credit. Album rankings have no release-year coverage. |
| Chart history | How many streams did the sampled songs record on the selected market’s weekly or daily chart dates within this window? | Up to three charted songs per artist. The sample prioritizes published peak dates inside the window, then higher published chart totals. Changing dates can change the sample. |

Chart history rolls up stream observations by published chart date. Weekly records count as published on that date. Daily and weekly values are queried separately. Gaps indicate missing observations, which includes off-chart dates or unavailable historical coverage. Album editions, featured releases, and shared tracks can appear in more than one selected artist’s catalogue. Figures from different artists should not be added together as a deduplicated total.

Historic catalogue-wide song and album stream totals require dated catalogue snapshots. The room displays the latest snapshot and published chart history as distinct metrics.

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
