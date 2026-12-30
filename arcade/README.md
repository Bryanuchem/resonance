# Arcade

Arcade runs on one computer. Open [the room](http://127.0.0.1:5173/arcade) inside Resonance or [the standalone screen](http://127.0.0.1:5173/standalone.html) for a TV. The standalone page uses the same game engine and browser storage. It requires no backend, provider credentials or network service.

From the repository root, with Node.js 22 or newer installed, run

```powershell
npm --prefix frontend ci
npm --prefix frontend run dev -- --host 127.0.0.1
```

## Play a first game

![Arcade setup with a choice of seven games](../docs/devlog/rooms/arcade.png)

1. Choose **Music IQ** and **Versus**. Enter two names or select returning players.
2. Choose **Buzzers** and check each player's key. Set the number of rounds and the answer timer.
3. Start the game and reveal the question. The first buzzer gets the floor. Answer with a numbered key or click an answer. With steals enabled, an incorrect answer gives another side a chance.
4. Review the explanation and correct the verdict if necessary. Finish the game to record the result. Abandoning it leaves the leaderboard untouched.

For one player, try Solo. Teams share a score. Co-op gives everyone one target. Turns assign the next player, Pass & play lets each side answer privately and Host lets one person adjudicate spoken answers. Use the fullscreen button for a shared screen.

## Rounds

| Game | What happens |
| --- | --- |
| Music IQ | Identify an artist, year, release or the earliest of a group of releases. |
| Chart Wars | Compare real community-listen counts and dated chart positions, guess count ranges, or rank recordings. Fictional practice remains separate. |
| Name That Tune | Identify a title from a random excerpt. |
| Who Sang It | Choose the credited artist. At least two different named artists are needed. |
| One Second Challenge | Recognise a track in one second. |
| Music Auction | Players bid down the number of seconds they need. The lowest bidder gets one attempt. |
| Party Mix | Choose the trivia, chart and audio categories that are available for your group. |

Classic uses the chosen round count. Hot Seat gives a solo player a 60-second sprint in Music IQ or Chart Wars. Last Player Standing conceals everyone's answers, then eliminates players who miss. If everyone misses, all remaining players get another chance.

An unassisted correct answer earns 100 points. A hint reduces the base score to 50. The optional time bonus adds up to 10 points. An incorrect answer earns zero. A close game may use unused questions to break a tie. If a tie persists the result can be a draw.

## Clips

**Practise clips & filter the pool** lets you learn the twelve original synthesized tunes. Their artist names and listening profiles are fictional. For a personal game, choose audio files or a folder you have permission to use. The local provider reads common ID3v2.3/v2.4 MP3 text tags, falls back to `Artist - Title.ext`, hashes file contents to prevent exact duplicates, and checks decoded length and audibility before admitting the recording. Supported extensions include MP3, OGG, Opus, FLAC, WAV and M4A, subject to browser decoding. Files larger than 100 MB, shorter than one second, silent or unsupported are excluded; longer round settings additionally exclude recordings too short for those clips. No files are uploaded. Metadata notes can improve the tags for other audio formats.

For genre, year and familiarity filters, use **Load track notes** with your own independently kept JSON list. [Example notes](../examples/arcade-notes.json) show the fields. The file name must match a file you picked. A frequent track has at least 20 plays. A deep cut has 3 or fewer. Forgotten tracks have at least 10 plays and were last played at least a year before the latest listen in the pool. Date filters apply to discovery and last play. Unknown values never qualify for a restricted range.

The audio engine uses a seeded start time, checks the initial sound level and fades clip edges. Name That Tune and Who Sang It optionally replay the same excerpt at up to twice its initial length after a half-point hint; One Second Challenge and auction clip rules are unchanged. The answer timer waits for the browser to decode the clip. If a file fails and a spare round is available, choose **Replace unavailable clip**. A buzz, a new clip or leaving the game cancels the previous clip, including a pending decode. Clip selection uses the duration of the decoded recording. It does not attempt to recognise choruses.

## Data and boundaries

Music IQ combines the offline [MusicBrainz release-group snapshot](../frontend/src/arcade/releases.ts) with a curated set of [Wikidata albums](../frontend/src/arcade/catalogueData.ts). The combined library has 77 unique release facts, including 35 in the Afrobeats & Afropop pack. The artist collections are hand-curated packs, not exhaustive genre labels. Every question identifies its source. The original MusicBrainz snapshot is CC0 core metadata; Wikidata structured metadata is CC0 ([license](https://www.wikidata.org/wiki/Wikidata:Licensing)).

Chart Wars has independent selectable sources:

- **Community listens:** a frozen snapshot of public ListenBrainz sitewide recording/release-row counts for the week starting 2026-12-14 and ending 2026-12-21 UTC, retrieved 2026-12-30. 49 unique rows from the first 100 after removing duplicated recording identities, duplicated display names and missing IDs. These are community-submitted listen counts, not global streams; coverage is limited and biased toward this community and window.
- **Artist catalogue:** 35 selected Rihanna and 35 selected Kendrick Lamar cumulative public ListenBrainz recording totals as retrieved 2026-12-30. No time period start or complete catalogue ranking is implied. Other artist requests timed out or were unavailable; no values substituted.
- **Historical positions:** 23 dated US Billboard Hot 100 observations (1976–2019) retrieved from Wikidata's P2291 chart membership, qualifier P1352 ranking and P585 observation date, with Billboard references. These are documented positions on their stated dates, not automatically lifetime peaks. Movement questions require successive dated weeks for the same entity.
- **Practice chart:** the clearly fictional weekly numbers, kept separate.
- **Imported snapshot:** [JSON example](../examples/arcade-chart.json). Use only independently licensed or authorized chart observations; the app validates the format, dates, identity, values and provenance URL, not the truth of an imported claim. For a refreshed public ListenBrainz pack, run `python scripts/build_arcade_chart_snapshot.py new-chart.json --range week` and import the result. A failed refresh never overwrites a working snapshot.

[ListenBrainz terms and CC0 data policy](https://listenbrainz.org/terms-of-service/) · [statistics API](https://listenbrainz.readthedocs.io/en/latest/users/api/statistics.html) · [catalogue popularity API](https://listenbrainz.readthedocs.io/en/latest/users/api/popularity.html). The app does not count or fetch audio, query the Spotify API, read Spotify-derived Observatory metrics, or automatically access any user history. Counts describe only the separately published public community aggregate. No live network is necessary during a match. Decks, scope and answers are frozen before play; equal comparisons are excluded. Imported data and audio stay in the current tab. Leaderboards separate incompatible data and audio pools using a scope digest.

Future sources must provide explicit permission for the game and independently valid data. Licensed music playback itself remains a separate unresolved requirement; local recordings and the existing original demonstration motifs are the only available audio sources.

Saved results and names live in local storage for this browser and origin. On the leaderboard, select a match to see results with compatible rules and source/pool scope. Export scores to JSON before clearing site data. Players can remove their results or reset all results. Audio, file names and private notes stay in the current tab.

The standalone entry point lives in [frontend/standalone.html](../frontend/standalone.html). The room and standalone build share the [Arcade source](../frontend/src/arcade). Run `npm --prefix frontend test` for engine and clip checks, then `npm --prefix frontend run test:browser -- arcade standalone` with Playwright Chromium installed.
