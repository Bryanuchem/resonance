import type { CSSProperties } from "react";

import { durationLabel, sectionRuns, timingLabel, type PlaylistTrack, type Sequence } from "../../utils/playlist";

export function spotifyLink(track?: PlaylistTrack) {
    return track?.uri?.startsWith("spotify:track:")
        ? track.uri.replace("spotify:track:", "https://open.spotify.com/track/") : undefined;
}

const palettes = [
    ["#f0ba7d", "#962f54", "#30213b"], ["#c4dfda", "#276d79", "#1c2a45"],
    ["#c8b2e9", "#705eab", "#332449"], ["#e5ba93", "#a55042", "#3f2c2c"],
    ["#dfd9aa", "#60856c", "#293c33"], ["#d5b8ad", "#b35f71", "#452d50"],
];
function artworkStyle(seed: string): CSSProperties {
    let hash = 0;
    for (const letter of seed) hash = (hash * 31 + letter.charCodeAt(0)) | 0;
    const [a, b, c] = palettes[Math.abs(hash) % palettes.length];
    return { "--art-light": a, "--art-mid": b, "--art-dark": c } as CSSProperties;
}

export function TrackArt({ track }: { track: PlaylistTrack }) {
    const href = spotifyLink(track);
    if (href && track.artwork) return <a className="studio-track-art is-provider" href={href}
        target="_blank" rel="noreferrer" aria-label={"View " + track.title + " on Spotify"}>
        <img alt="" src={track.artwork} />
    </a>;
    return <span className="studio-track-art" aria-hidden="true" style={artworkStyle(track.title)}>
        <i />
    </span>;
}

export function CoverArt({ sequence, live = false }: { sequence: Sequence; live?: boolean }) {
    const track = sequence.tracks.find((row) => row.artwork && spotifyLink(row));
    if (live && track?.artwork) return <a className="studio-cover is-provider" href={spotifyLink(track)}
        target="_blank" rel="noreferrer" aria-label={"View " + track.title + " on Spotify"}>
        <img src={track.artwork} alt="" />
    </a>;
    return <span className="studio-cover" aria-hidden="true" style={artworkStyle(sequence.name)}>
        <i /><i /><i />
        <span>R<span className="studio-cover-spark" /></span>
    </span>;
}

export function TrackDuration({ track }: { track: PlaylistTrack }) {
    return <span className="studio-duration">{track.durationMs ? durationLabel(track.durationMs) : "—"}</span>;
}

export function SequenceMap({ sequence }: { sequence: Sequence }) {
    const runs = sectionRuns(sequence.tracks);
    if (!runs.length) return null;
    return <div className="studio-map" aria-label="Sequence overview">
        <div className="studio-map-header"><span>SEQUENCE MAP</span><span>{timingLabel(sequence.tracks)} total</span></div>
        <div className="studio-map-segments">
            {runs.map((run, index) => <a key={run.start} href={"#studio-track-" + run.tracks[0].id}
                style={{ flexGrow: run.tracks.length, "--segment": palettes[index % palettes.length][0] } as CSSProperties}
                title={(run.name || "Unsectioned") + " · " + run.tracks.length + " tracks"}>
                <strong>{run.name || "Unsectioned"}</strong>
                <small>{run.tracks.length} · {timingLabel(run.tracks)}</small>
            </a>)}
        </div>
    </div>;
}
