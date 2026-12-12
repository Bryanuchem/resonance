# Time Capsule

Time Capsule reads a user-supplied Spotify Extended Streaming History ZIP. It operates independently of the Listening Room's Spotify connection.

## Import an export

1. Request **Extended Streaming History** from [Spotify Account Privacy](https://www.spotify.com/account/privacy/).
2. When Spotify makes the export available, download the ZIP to Downloads. The native backend checks Downloads on startup and every minute while it runs. For Docker, place the completed ZIP in `imports/time-capsule/` in the Resonance checkout.
3. Open **Time Capsule** to see the imported history. Use **Scan inbox** to check immediately. Clean batches are imported automatically. Batches with invalid music records stay out of the timeline until you choose to import the valid rows. Keep the original ZIP in place until review is finished.

Downloads scanning reads ZIPs in place and recognizes Spotify exports by their extended history audio files. It skips unrelated archives and partial downloads. Set `RESONANCE_HISTORY_DOWNLOADS` to a custom folder if your browser uses one, or set it to an empty value to disable Downloads scanning.

The API also checks the inbox on startup and every day at 04:00 while it is running. Set `RESONANCE_HISTORY_IMPORT_HOUR` and optionally `RESONANCE_HISTORY_IMPORT_TIMEZONE` (for example, `Africa/Lagos`) in `.env`. The native process defaults to the machine timezone and Docker defaults to UTC. The browser uses its own local timezone to display anniversaries and filter listening dates.

Override `RESONANCE_HISTORY_INBOX` and `RESONANCE_HISTORY_DATABASE` for native installs. Docker mounts the checkout's inbox and data directory. The database keeps music titles, album and artist names, stream-end timestamps, duration, skip status, and import reports. The importer uses digests to recognize repeated archives and streams. It omits IP addresses, device information, and unrelated ZIP members. Delete private exports manually when you no longer need them.

## Download an issued export

For an issued direct HTTPS Spotify download URL, run:

```powershell
python scripts/download_spotify_history.py
```

The script prompts for the URL without echoing it. It also accepts `RESONANCE_SPOTIFY_EXPORT_URL` in its process environment for a later scheduler. Set `--inbox` if you configured a custom inbox. The script retries temporary download failures up to three times by default. It writes a temporary file, checks that the ZIP contains extended history, and moves the completed file into the inbox.

Spotify documents a request-and-download flow for personal data exports. The script requires an already-issued direct link and has no browser session or credentials. If the link opens a sign-in page, use the browser to download and place the ZIP in the inbox. A live issued download link is needed to verify the script against Spotify. [Spotify data rights and privacy choices](https://support.spotify.com/lb-en/article/data-rights-and-privacy-settings/)

## Metrics and daily listens

A **stream record** is one valid exported music row after deduplication, including skipped and partial rows. **Listening time** sums actual exported milliseconds. The day uses the reported stream-end time converted into the browser timezone. Top artists and tracks rank by listening time. The importer reads extended audio history and excludes identifiable spoken-word rows. [Spotify export fields](https://support.spotify.com/sg-en/article/understanding-your-data/)

**On This Day** groups matching calendar dates by year. Each highlight is the song with the most plays that day, counting the same title and artist together across releases. Total listening time breaks ties. Choose **View day** for that date's hourly listening, rankings and full timeline.

**Full History** accepts inclusive local dates. Set **From** and choose **Use From date only** for a single day. Choose an artist from the rankings or the artist field to see their songs and albums. Add a second name in **Compare with** to see each artist's share of their combined time, their top song by time and separate trend lines. **All time** keeps your artists and **All artists** keeps your dates.

Rankings show every match, initially in batches of 20, and can switch between time and play count. Artist names come from the exported album artist field. Songs and albums use the title plus artist, so similarly named albums by different artists stay separate. Unknown metadata remains labelled. Metrics cover the entire selection even when only one timeline page is visible.

The chart groups local stream-end dates by day, week starting Monday, month or year. For a single date it uses local clock hours. Gaps between recorded periods show zero recorded time, which may also reflect gaps in an export. Expand the table below the chart to read values without hovering.

ListenBrainz has an incremental listens endpoint for independently collected scrobbles. A future connector would need a supported capture source and explicit opt-in before syncing. ListenBrainz's Spotify connector reads the Spotify API, so routing it through ListenBrainz would still leave Spotify API provenance to resolve. Spotify's developer policy restricts analytics derived from Spotify Platform data. Scrobbles are qualified listen events and should remain separate from measured listening minutes unless the source provides actual played time. [ListenBrainz core API](https://listenbrainz.readthedocs.io/en/latest/users/api/core.html) · [ListenBrainz Spotify reader architecture](https://listenbrainz.readthedocs.io/en/latest/developers/architecture.html) · [Spotify Developer Policy](https://developer.spotify.com/policy)
