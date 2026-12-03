# Observatory portfolio post drafts

## Release dates across editions

I expected a music catalogue's release-year filter to be straightforward. A track can appear as a single, on an album, and on a reissue, each with its own date. In Observatory, I use the recording identifier to compare available Spotify editions when provider access is authorized. I preserve the source's precision and surface unknown dates. The fictional demo shows how a year-only date can still support a useful filter.

## What a stream total covers

While building Observatory, I learned how easily a dashboard can overstate what its data covers. A Top 200 chart describes the streams published for those chart entries. Catalogue counts describe cumulative snapshots, and a dated export describes streams earned in its own coverage window. I kept those measures separate and gave missing observations an explicit state. The public demo uses fictional data to make those distinctions visible.

## Background indexing and rate limits

The first release-date indexing UI needed to answer three questions. How much work ran? How many dates were verified? When can it resume? Observatory now shows checked and verified counts for each artist, keeps partial results visible, and saves Spotify's retry time so a restart respects the same cooldown. The close-out demo uses fictional data and leaves the live adapters gated.
