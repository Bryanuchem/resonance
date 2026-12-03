# Resonance: 7 Days of Building for Fun

## Purpose

Run a seven-day LinkedIn build-in-public series around Resonance, an open-source, local-first music companion. The primary story is rediscovering the joy of building something for personal enjoyment in a world of serious projects, commercial goals and career pressures. The secondary goal is to make software engineering, data analysis, data engineering and creative design skills visible through real work.

Repository: https://github.com/Bryanuchem/resonance

This is a public development series, not a claim that the entire application was built in seven calendar days. Work already exists. Share progress honestly, including work completed before the series. Seven days is a publishing cadence, not a delivery deadline.

## Day 1: Introduction (proposed copy)

In a world where we're constantly building serious projects, solving business problems, chasing opportunities and trying to make money, I think it's important to occasionally build something simply because we enjoy it.

For me, music has always been one of those things I genuinely love.

So, I decided to combine that with another thing I enjoy: building software.

Over the next seven days, I'll be sharing the development of **Resonance**, an open-source, personal music companion that brings together music, software engineering, data analysis and a little creativity.

From immersive listening experiences and personal listening histories to playlist curation, artist analytics and interactive music games, I want to explore what happens when we build around something we genuinely enjoy.

I'll be sharing the progress, technical decisions, challenges and interesting discoveries along the way, with the source code publicly available on GitHub.

No business plan. No monetisation strategy. No pressure to find customers.

Just seven days of building something for the fun of it.

Day 1/7 🎵

https://github.com/Bryanuchem/resonance

#BuildInPublic #SoftwareEngineering #DataAnalytics #OpenSource

## Editorial calendar

| Day | Focus | Narrative | Evidence to prepare |
| --- | --- | --- | --- |
| 1 | Introduction | Building for enjoyment instead of commercial outcomes | Project overview, repository link, simple branded cover or representative demo |
| 2 | Listening Room | Making everyday listening more enjoyable; synchronising with an external playback system | Five views, fullscreen demo, playback reconciliation ADR, actual test evidence |
| 3 | Time Capsule | Turning personal listening records into memories and meaningful insights | Import workflow, deduplication, privacy choices, timeline and charts using fictional or expressly approved data |
| 4 | Observatory | How hard can comparing two artists really be? | Artist comparison dashboard, release-date matching, credit attribution, chart coverage, rate-limit handling |
| 5 | Playlist Studio | Playlist creation is an art, not an automation problem | Actual curation workflow, sequence editing and other implemented capabilities |
| 6 | Music Universe | Music as a network of relationships rather than isolated songs | Actual artist or recording relationship exploration, graph and metadata provenance |
| 7 | Arcade and retrospective | Making music interactive and reflecting on what was learned | Working game demonstration if available; otherwise an honest design experiment, unresolved constraints and recap |

Do not force Arcade implementation to meet the publishing schedule. It remains deferred until the other modules are ready. If a later module is incomplete, write about its design or a genuine experiment, explicitly distinguish planned work from implemented work, or adjust the editorial order. Do not invent completed features.

## Voice and format

- First person, conversational, reflective, technically credible and British English.
- Avoid em dashes, corporate jargon, motivational clichés, exaggerated claims and engagement bait.
- Lead with the human motivation or a concrete problem, not a technology inventory.
- Let the implementation demonstrate competence rather than asserting expertise.
- Use short paragraphs and a small number of relevant hashtags; aim for 150–300 words when appropriate, not a mandatory length.
- Use a consistent Day N/7 marker and repository link.
- Preserve the user's personal voice and humour without turning each post into a formula.
- Never imply independent manual authorship of every line; describe the development approach accurately, including AI-assisted tooling where relevant.

## Codex workflow

1. Inspect the current main branch, recent commits, relevant code, architecture notes, tests and development logs before drafting each post. Use actual evidence, not the initial specification, as the source of truth.
2. Choose one primary story per day: motivation, challenge, approach, result and takeaway. Optional deeper technical notes belong in the repository rather than crowding the post.
3. Reuse existing Listening Room materials in `docs/devlog/listening-room/`, the development log, the playback reconciliation ADR and `docs/devlog/2026-12-02-listening-room-posts.md`. Do not overwrite existing drafts.
4. For later modules, capture clear screenshots or a short screen recording of working features. Use consistent visual identity and readable charts. Prefer a single strong visual or short demonstration over a large collection of assets.
5. Use fictional demo data and original or properly licensed assets for public media. Never expose credentials, tokens, personal listening history, private participant names or sensitive local paths. Avoid copyrighted music in public demos unless authorised. Respect provider display, data use and redistribution requirements.
6. Validate claims against code and test results. Distinguish live provider testing from mocked tests, source coverage from complete catalogue statistics, and measured values from illustrative data. Do not claim CI passed unless verified.
7. Save each day's copy as `docs/devlog/build-in-public/day-0N-<topic>.md`. Include a clearly marked copy-ready LinkedIn draft, suggested visual asset paths, source links/commit references, a short fact-check note and an optional alternative hook. Store newly approved public assets alongside the drafts in an assets directory or link existing files.
8. Keep a simple series index with day, draft status, evidence status, publication status and optional published link. Do not mark a post as published unless the user confirms or a publication is verified.
9. Present drafts and media to the user for review. Do not publish to LinkedIn or schedule posts automatically.

## Technical angles worth preserving

- Listening Room: OAuth PKCE, OS credential storage, optimistic playback updates, reconciliation, adaptive polling and graceful provider restrictions.
- Time Capsule: ETL, import validation, duplicate detection, timezones, actual listening duration and privacy-conscious storage.
- Observatory: entity resolution across editions, ISRC matching, separation of release dates and observation dates, missing data versus zero, chart versus catalogue coverage, artist credit attribution, retries and persistent cooldowns. Do not describe an earliest observed edition as a guaranteed original release. Verify provider permissions before publishing or distributing third-party data.
- Playlist Studio: interaction design and creative control; only discuss implemented functionality.
- Music Universe: graph modelling, metadata provenance and identity matching; only discuss implemented functionality.
- Arcade: local multiplayer, name-based leaderboards, independent data and audio licensing constraints. No claim that mainstream blind audio playback has been solved unless it has been validated.

## End-of-series deliverables

- Seven review-ready posts, or honest substitutions where implementation is incomplete.
- Relevant screenshots, GIFs or short demonstrations.
- A maintained public repository with clear setup instructions and documented limitations.
- A concise portfolio case study linking motivation, architecture, key engineering decisions, verified results, limitations and lessons learned.
- Reusable factual material for a CV, GitHub profile and technical interviews.

## Guardrails

Building is the hobby. Documentation is the portfolio strategy. Neither should become another job. Do not introduce new features, paid services, deadlines or infrastructure solely to produce content. This document authorises editorial preparation, not implementation or publication.

The user will decide when Day 1 begins and approve final copy and assets.
