export const demoTrack = {
    title: "After the Rain",
    artist: "The Lantern Hours",
    album: "Blue Windows",
    artwork_url: null,
    spotify_url: null,
};

export async function installPlaybackFixture(page, connected = true) {
    const desk = { id: "desk", name: "Desk speakers", is_active: true, is_restricted: false };
    const phone = { id: "phone", name: "Pocket speaker", is_active: false, is_restricted: false };
    const playingTrack = {
        ...demoTrack,
        uri: "spotify:track:Example1",
        spotify_url: "https://open.spotify.com/track/Example1",
        artist_url: "https://open.spotify.com/artist/ExampleArtist",
        album_url: "https://open.spotify.com/album/ExampleAlbum",
    };
    const secondTrack = {
        ...playingTrack,
        title: "Night Ferry",
        uri: "spotify:track:Example2",
        spotify_url: "https://open.spotify.com/track/Example2",
    };
    const state = {
        mode: "spotify",
        status: "playing",
        track: playingTrack,
        message: null,
        progress_ms: 47000,
        duration_ms: 213000,
        volume_percent: 65,
        shuffle: false,
        repeat: "off",
        device: desk,
    };
    const saved = new Set([secondTrack.uri]);
    const selection = {
        title: secondTrack.title,
        kind: "track",
        uri: secondTrack.uri,
        subtitle: secondTrack.artist,
        url: null,
        playable: true,
    };
    const queued = [];

    await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
        const path = new URL(route.request().url());
        const method = route.request().method();
        const reply = (json) => route.fulfill({ json });

        if (path.pathname.endsWith("/spotify/status")) {
            return reply({
                configured: connected,
                connected,
                can_control: connected,
                can_read_playback: connected,
                can_use_library: connected,
            });
        }

        if (path.pathname.endsWith("/now-playing")) {
            return reply(path.searchParams.get("mode") === "demo"
                ? { ...state, mode: "demo", track: demoTrack }
                : state);
        }

        if (path.pathname.endsWith("/music/saved")) {
            const uri = path.searchParams.get("uri");
            if (method === "GET") {
                return reply({ saved: saved.has(uri) });
            }

            if (path.searchParams.get("saved") === "true") saved.add(uri);
            else saved.delete(uri);
            return route.fulfill({ status: 204 });
        }
        if (path.pathname.endsWith("/music/play")) {
            state.track = secondTrack;
            state.progress_ms = 0;
            return route.fulfill({ status: 204 });
        }
        if (path.pathname.endsWith("/music")) {
            const items = path.searchParams.get("source") === "liked" && !saved.has(selection.uri)
                ? [] : [selection];
            return reply({ items, next_offset: null, next_cursor: null });
        }
        if (path.pathname.endsWith("/devices/transfer")) {
            state.device = { ...phone, is_active: true };
            return route.fulfill({ status: 204 });
        }
        if (path.pathname.endsWith("/devices")) {
            return reply([desk, phone]);
        }
        if (path.pathname.endsWith("/up-next")) {
            return reply(null);
        }
        if (path.pathname.endsWith("/queue") && method === "GET") {
            return reply(queued);
        }
        if (path.pathname.endsWith("/queue")) {
            queued.push(selection);
        } else if (path.pathname.endsWith("/shuffle")) {
            state.shuffle = path.searchParams.get("state") === "true";
        } else if (path.pathname.endsWith("/repeat")) {
            state.repeat = path.searchParams.get("state");
        } else if (path.pathname.endsWith("/seek")) {
            state.progress_ms = Number(path.searchParams.get("position_ms"));
        } else if (path.pathname.endsWith("/previous")) {
            state.track = secondTrack;
            state.progress_ms = 0;
        } else if (path.pathname.endsWith("/pause")) {
            state.status = "paused";
        } else if (path.pathname.endsWith("/play")) {
            state.status = "playing";
        }
        return route.fulfill({ status: 204 });
    });

    return state;
}
