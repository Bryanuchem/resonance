import type { NowPlaying, PlaybackAction, Track } from "../api/listeningRoom";

interface DemoTrack extends Track {
    duration: number;
}

export interface DemoState {
    tracks: DemoTrack[];
    index: number;
    playback: NowPlaying;
    observedAt: number;
}

const extraTracks: DemoTrack[] = [
    {
        title: "Night Ferry",
        artist: "Morrowfield",
        album: "Tidal Maps",
        artwork_url: null,
        spotify_url: null,
        duration: 188_000,
    },
    {
        title: "Open Window",
        artist: "June Static",
        album: "Rooms in Colour",
        artwork_url: null,
        spotify_url: null,
        duration: 245_000,
    },
];

export function createDemo(playback: NowPlaying | null, observedAt: number): DemoState | null {
    if (playback?.mode !== "demo" || !playback.track || !playback.duration_ms) return null;
    const first = { ...playback.track, duration: playback.duration_ms };
    return {
        tracks: [first, ...extraTracks],
        index: 0,
        playback: { ...playback, track: first, shuffle: false, repeat: "off" },
        observedAt,
    };
}

export type DemoAction = PlaybackAction | { type: "ended" } | { type: "select"; track: Track };

export function updateDemo(state: DemoState, action: DemoAction, now: number): DemoState {
    const { playback, tracks, index } = state;
    const duration = tracks[index].duration;
    const elapsed = playback.status === "playing" ? Math.max(0, now - state.observedAt) : 0;
    const position = Math.min(duration, (playback.progress_ms ?? 0) + elapsed);

    function choose(next: number): DemoState {
        const track = tracks[next];
        return {
            ...state,
            index: next,
            observedAt: now,
            playback: {
                ...playback,
                track,
                duration_ms: track.duration,
                progress_ms: 0,
                status: "playing",
            },
        };
    }

    switch (action.type) {
        case "select": {
            const next = tracks.findIndex((track) => track === action.track);
            return next < 0 ? state : choose(next);
        }
        case "play":
            if (position >= duration) return choose(index);
            return {
                ...state,
                playback: { ...playback, status: "playing", progress_ms: position },
                observedAt: now,
            };
        case "pause":
            return {
                ...state,
                playback: { ...playback, status: "paused", progress_ms: position },
                observedAt: now,
            };
        case "seek":
            return {
                ...state,
                playback: { ...playback, progress_ms: action.positionMs },
                observedAt: now,
            };
        case "ended":
            if (playback.repeat === "track") return choose(index);
            if (index === tracks.length - 1 && playback.repeat === "off") {
                return {
                    ...state,
                    playback: { ...playback, status: "paused", progress_ms: duration },
                    observedAt: now,
                };
            }
            return choose((index + 1) % tracks.length);
        case "next":
            return choose((index + 1) % tracks.length);
        case "previous":
            return choose((index + tracks.length - 1) % tracks.length);
        case "volume":
            return { ...state, playback: { ...playback, volume_percent: action.percent } };
        case "repeat":
            return { ...state, playback: { ...playback, repeat: action.state } };
        case "shuffle": {
            // Reverse the three-song rotation so Next always has a new destination.
            const order = [...tracks].reverse();
            return {
                ...state,
                tracks: order,
                index: order.indexOf(tracks[index]),
                playback: { ...playback, shuffle: action.state },
            };
        }
        case "queue":
            return state;
    }
}
