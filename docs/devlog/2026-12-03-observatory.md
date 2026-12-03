# Observatory close-out

Observatory opens on a fictional catalogue. The demo compares Morrowfield and Hollow Coast, then switches to a release-year filter. It also shows why a year with no verified matches remains inconclusive when some catalogue dates are missing.

The backend retains the Top 200 chart adapter. The dashboard keeps cumulative catalogue snapshots and authorized local daily imports in separate views. Historical monthly listener tracking and comprehensive catalogue-wide streaming statistics remain deferred until authorized sources are available.

The earlier Tems test established why edition dates need a recording identifier. The album and single versions of *Me & U* appeared under different Spotify IDs. Their ISRC matched, and Spotify returned the earlier single. The close-out also preserves year and month precision, bounds indexing work and retains cooldowns. The demo images below use fictional names, counts and releases.

| Example | What to look for |
| --- | --- |
| [Catalogue comparison](observatory/catalogue.png) | Independent totals, snapshot dates and artist rankings. |
| [Catalogue charts](observatory/charts.png) | Lead and featured shares and artist attribution. |
| [2023 release filter](observatory/release-year.png) | A year-only date is sufficient to match. |
| [2022 coverage state](observatory/coverage.png) | Unknown release dates remain visible as gaps. |
| [Demo GIF](observatory/preview.gif) | Catalogue comparison, year selection and coverage. |

See the [data guide](../architecture/observatory.md) for source permissions, setup and metric definitions. The browser capture was exercised with the real local API and fictional fixtures. The gated live providers were not exercised during this close-out.

Local verification passed 76 backend tests, four frontend unit tests, and nine browser regression tests plus the one-off browser capture and verification. The frontend production build passed with a chart bundle size warning. The previous [GitHub Actions run](https://github.com/Bryanuchem/resonance/actions/runs/47201364300) reported both jobs failed and its logs were unavailable. The local close-out has no remote CI result.
