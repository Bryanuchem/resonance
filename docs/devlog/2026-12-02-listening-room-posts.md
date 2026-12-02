# LinkedIn drafts

## Playback that follows Spotify

I’m building Resonance, a local Spotify companion. One deceptively tricky bit was deciding when the UI should believe a playback command. Spotify can acknowledge a seek before the playback device reports the new position.

I preview the change in the UI, then check it against a newer device snapshot. The app also changes how often it checks around track transitions and respects Spotify’s retry window. It’s a small example of keeping software responsive while an external service remains the source of truth.

See the [implementation](https://github.com/Bryanuchem/resonance) and the [playback decision](https://github.com/Bryanuchem/resonance/blob/main/docs/decisions/2026-12-02-playback-reconciliation.md).

## A local sign-in that can survive a restart

I wanted to restart a music companion during development without having to sign in again. Resonance uses Spotify Authorization Code with PKCE and keeps tokens server-side. Where the OS provides a credential store, it can restore the latest local session within 24 hours. With no store, it uses a session in memory.

The expiry and disconnect behavior matter as much as the happy path. There are regression tests for both.

[Resonance source and setup](https://github.com/Bryanuchem/resonance)

## A room for what’s playing

I built a Listening Room for Resonance with five views around the same playback state. Cinema makes room for artwork. Vinyl has a decorative record. Desktop is a compact player. Fullscreen keeps the artwork in focus and reveals the controls when you move the pointer.

I’m sharing the demo using fictional tracks and original CSS artwork. You can run it without Spotify credentials.

[Resonance and the Listening Room demo](https://github.com/Bryanuchem/resonance)
