import { useRef, useState } from "react";

import { playSelection, playSequence } from "../../api/music";
import { sendPlaybackCommand } from "../../api/listeningRoom";
import { durationLabel, type PlaylistTrack } from "../../utils/playlist";
import { spotifyLink } from "./StudioVisuals";
import { TrackCredit } from "./TrackSequence";

export function AuditionPanel({ tracks, selectedId, select }: {
    tracks: PlaylistTrack[]; selectedId?: string; select: (id: string) => void;
}) {
    const index = Math.max(0, tracks.findIndex((track) => track.id === selectedId));
    const first = tracks[index];
    const next = tracks[index + 1];
    const [busy, setBusy] = useState(false);
    const inFlight = useRef(false);
    const [feedback, setFeedback] = useState<{ id: string; text: string; error?: boolean }>();
    const response = feedback?.id === first?.id ? feedback : undefined;

    async function audition(action: "track" | "pair" | "pause") {
        const pair = action === "pair";
        if (!first?.uri || (pair && !next?.uri) || inFlight.current) return;
        inFlight.current = true;
        setBusy(true);
        setFeedback(undefined);
        try {
            if (action === "pause") await sendPlaybackCommand({ type: "pause" });
            else if (pair && next?.uri) await playSequence([first.uri, next.uri]);
            else await playSelection(first.uri);
            setFeedback({ id: first.id, text: action === "pause" ? "Requested pause on your active Spotify device."
                : pair ? "Requested ordered playback of “" + first.title + "” and “" + next.title + "” on Spotify."
                : "Requested “" + first.title + "” on Spotify." });
        } catch (failure) {
            setFeedback({ id: first.id, text: failure instanceof Error ? failure.message : "Could not request Spotify playback.", error: true });
        } finally { inFlight.current = false; setBusy(false); }
    }

    return <aside id="studio-audition" className={"studio-audition" + (!first?.uri ? " is-local" : "")} aria-label="Audition panel">
        <div className="studio-audition-label"><span className="studio-eyebrow">LISTENING DESK</span>
            <strong>Audition</strong>{first?.uri ? <a className="studio-source" href="https://open.spotify.com/" target="_blank" rel="noreferrer"><img src="/spotify-white.png" alt="Open Spotify" /></a> : <small>Silent local draft</small>}
        </div>
        <div className="studio-audition-track">
            {first ? <><TrackCredit track={first} /><small>{first.durationMs ? durationLabel(first.durationMs) : "—"}</small></>
                : <span className="studio-hint">Select a track in your sequence.</span>}
        </div>
        <div className="studio-audition-next">
            <small>UP NEXT IN DRAFT</small>{next?.uri ? <a href={spotifyLink(next)} target="_blank" rel="noreferrer">{next.title}</a> : <strong>{next?.title ?? "End of sequence"}</strong>}
        </div>
        <div className="studio-actions">
            <button disabled={index === 0 || !first || busy} onClick={() => select(tracks[index - 1].id)} aria-label="Previous draft track">‹</button>
            {first?.uri && <>
                <button disabled={busy} className="studio-accent" onClick={() => void audition("track")}>Play track</button>
                <button disabled={!next?.uri || busy} onClick={() => void audition("pair")}>Play two tracks</button>
                <button disabled={busy} onClick={() => void audition("pause")}>Pause Spotify</button>
            </>}
            <button disabled={!next || busy} onClick={() => select(next.id)} aria-label="Next draft track">›</button>
        </div>
        <div className="studio-audition-note">
            {first && !first.uri ? "Local tracks are metadata only. No audio is generated or mixed." :
                "Playback runs on your active Spotify device; check its state and shuffle settings."}
            {response && <span role={response.error ? "alert" : "status"}>{response.text}</span>}
        </div>
    </aside>;
}
