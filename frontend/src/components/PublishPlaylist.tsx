import { useRef, useState } from "react";

import { createPrivatePlaylist, type Publication } from "../api/publishPlaylist";
import { fetchSpotifyConnection, spotifyLoginUrl } from "../api/spotify";

import "./publishPlaylist.css";

interface Props {
    name: string;
    uris: string[];
    titles: string[];
    disabled: boolean;
}

type Stage = "checking" | "connect" | "review" | "writing" | "done" | "error";

export function PublishPlaylist({ name, uris, titles, disabled }: Props) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [stage, setStage] = useState<Stage>("checking");
    const [issue, setIssue] = useState("");
    const [result, setResult] = useState<Publication | null>(null);
    const validName = name.trim().length > 0 && name.trim().length <= 100;

    async function review() {
        dialog.current?.showModal();
        setStage("checking");
        setIssue("");
        try {
            const status = await fetchSpotifyConnection(new AbortController().signal);
            if (!status.configured) {
                setIssue("Configure Spotify on the local server before publishing.");
                setStage("error");
                return;
            }
            setStage(status.connected && status.can_publish ? "review" : "connect");
        } catch {
            setIssue("Could not check your Spotify connection. Your draft is still here.");
            setStage("error");
        }
    }

    async function publish() {
        if (stage !== "review" || disabled || !validName) return;
        setStage("writing");
        try {
            setResult(await createPrivatePlaylist(name.trim(), uris));
            setStage("done");
        } catch (error) {
            const message = error instanceof Error ? error.message : "Publication interrupted.";
            setIssue(message + " Check Spotify before creating another copy.");
            setStage("error");
        }
    }

    return (
        <>
            <button type="button" disabled={disabled || !validName} onClick={review}>
                Publish to Spotify
            </button>
            <dialog
                className="publish-dialog"
                ref={dialog}
                aria-labelledby="publish-heading"
                onCancel={(event) => {
                    if (stage === "writing") event.preventDefault();
                }}
            >
                <h2 id="publish-heading">{name}</h2>
                {stage === "checking" && <p role="status">Checking access…</p>}
                {stage === "connect" && (
                    <>
                        <p>Connect Spotify in a new tab to allow private playlist creation.</p>
                        <a href={spotifyLoginUrl} target="_blank" rel="noreferrer">Connect Spotify ↗</a>
                        <button type="button" onClick={review}>Check again</button>
                    </>
                )}
                {stage === "review" && (
                    <>
                        <p>
                            Create a new private playlist with {uris.length} tracks in this order.
                            Existing playlists stay untouched. Notes and candidates stay here.
                        </p>
                        <ol>{titles.map((title, index) => <li key={index}>{title}</li>)}</ol>
                        <button type="button" onClick={publish}>Create private playlist</button>
                    </>
                )}
                {stage === "writing" && <p role="status">Creating your private playlist…</p>}
                {stage === "error" && <p role="alert">{issue}</p>}
                {stage === "done" && result && (
                    <>
                        <p role="status">Spotify confirmed {result.confirmed_tracks} of {uris.length} tracks.</p>
                        {result.issue && (
                            <p role="alert">{result.issue} Check the partial copy before retrying.</p>
                        )}
                        <a href={result.url} target="_blank" rel="noreferrer">Open playlist ↗</a>
                    </>
                )}
                {stage !== "writing" && (
                    <button type="button" onClick={() => dialog.current?.close()}>
                        {stage === "review" ? "Cancel" : "Close"}
                    </button>
                )}
            </dialog>
        </>
    );
}
