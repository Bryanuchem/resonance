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
| Chart Wars | Rank tracks, compare weekly numbers and calculate changes in a fictional chart. |
| Name That Tune | Identify a title from a random excerpt. |
| Who Sang It | Choose the credited artist. At least two different named artists are needed. |
| One Second Challenge | Recognise a track in one second. |
| Music Auction | Players bid down the number of seconds they need. The lowest bidder gets one attempt. |
| Party Mix | Alternate shuffled trivia, fictional chart and eligible audio questions. |

Classic uses the chosen round count. Hot Seat gives a solo player a 60-second sprint in Music IQ or Chart Wars. Last Player Standing conceals everyone's answers, then eliminates players who miss. If everyone misses, all remaining players get another chance.

An unassisted correct answer earns 100 points. A hint reduces the base score to 50. The optional time bonus adds up to 10 points. An incorrect answer earns zero. A close game may use unused questions to break a tie. If a tie persists the result can be a draw.

## Clips

**Practise clips & filter the pool** lets you learn the twelve original synthesized tunes. Their artist names and listening profiles are fictional. For a personal game, choose audio files you have permission to use. Name them `Artist - Title.ext`. Supported extensions include MP3, OGG, Opus, FLAC, WAV and M4A. Your browser must be able to decode the file. Unsupported, silent and too-short audio can prevent a round from playing.

For genre, year and familiarity filters, use **Load track notes** with your own independently kept JSON list. [Example notes](../examples/arcade-notes.json) show the fields. The file name must match a file you picked. A frequent track has at least 20 plays. A deep cut has 3 or fewer. Forgotten tracks have at least 10 plays and were last played at least a year before the latest listen in the pool. Date filters apply to discovery and last play. Unknown values never qualify for a restricted range.

The audio engine uses a seeded start time, checks the initial sound level and fades clip edges. The answer timer waits for the browser to decode the clip. If a file fails and a spare round is available, choose **Replace unavailable clip**. A buzz, a new clip or leaving the game cancels the previous clip, including a pending decode. Clip selection uses the duration of the decoded recording. It does not attempt to recognise choruses.

## Data and boundaries

Music IQ draws from an offline [MusicBrainz release-group snapshot](../frontend/src/arcade/releases.ts). Chart Wars has a separate [fictional weekly chart](../frontend/src/arcade/charts.ts). Decks are generated once per game using a seed. No Spotify data, audio, library history or Observatory metrics feed the game.

Saved results and names live in local storage for this browser and origin. On the leaderboard, select a match to see results with compatible rules. Export scores to JSON before clearing site data. Players can remove their results or reset all results. Audio, file names and private notes stay in the current tab.

The standalone entry point lives in [frontend/standalone.html](../frontend/standalone.html). The room and standalone build share the [Arcade source](../frontend/src/arcade). Run `npm --prefix frontend test` for engine and clip checks, then `npm --prefix frontend run test:browser -- arcade standalone` with Playwright Chromium installed.
