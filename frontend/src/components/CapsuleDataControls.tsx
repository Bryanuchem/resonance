import { useState } from "react";

import {
    clearCapsuleHistory,
    exportCapsuleHistory,
    resumeCapsuleImports,
    type HistoryOverview,
} from "../api/timeCapsule";

interface ControlsProps {
    overview?: HistoryOverview;
    onRefresh: () => void;
    onClear: () => void;
}

export function CapsuleDataControls({ overview, onRefresh, onClear }: ControlsProps) {
    const [confirming, setConfirming] = useState<number>();
    const [confirmation, setConfirmation] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

    function cancel() {
        setConfirming(undefined);
        setConfirmation("");
    }

    async function run(action: () => Promise<string>) {
        setBusy(true);
        setError("");
        setMessage("");
        try {
            setMessage(await action());
        } catch (failure) {
            setError(failure instanceof Error ? failure.message : "Could not update Time Capsule.");
        } finally {
            cancel();
            setBusy(false);
        }
    }

    async function download() {
        const url = URL.createObjectURL(await exportCapsuleHistory());
        const link = document.createElement("a");
        link.href = url;
        link.download = "resonance-history.json";
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
        return "Download requested. Keep the JSON file private.";
    }

    function clear() {
        if (!overview || overview.revision !== confirming || confirmation !== "DELETE HISTORY") return;
        void run(async () => {
            await clearCapsuleHistory(overview.revision, confirmation);
            onClear();
            return "Local history cleared. Imports are paused.";
        });
    }

    function resume() {
        if (!overview?.imports_paused) return;
        void run(async () => {
            await resumeCapsuleImports(overview.revision);
            onRefresh();
            return "Imports resumed. Use Scan inbox to check now.";
        });
    }

    const empty = !overview?.last_day && !overview?.reports.length;
    return (
        <details className="capsule-inbox" onToggle={(event) => {
            if (!event.currentTarget.open) cancel();
        }}>
            <summary>Data controls{overview?.imports_paused && " · Imports paused"}</summary>
            <div className="capsule-inbox-body">
                {!overview ? (
                    <p>Data controls require a current history overview.</p>
                ) : overview.imports_paused ? (
                    <>
                        <p>
                            All scans are paused. Resuming allows ZIPs still in Downloads or the inbox
                            to be imported again. Move any unwanted ZIPs out of both folders first.
                        </p>
                        <button type="button" disabled={busy} onClick={resume}>Resume imports</button>
                    </>
                ) : empty ? (
                    <p>There are no imported plays or reports to manage.</p>
                ) : confirming !== undefined && confirming === overview.revision ? (
                    <div className="capsule-confirm">
                        <h3>Clear all imported history?</h3>
                        <p>
                            This permanently removes every local play and import report, across all dates
                            and artists. Scans will pause. Your original ZIPs and Spotify account stay untouched.
                        </p>
                        <label>
                            Type DELETE HISTORY to confirm
                            <input
                                type="text"
                                autoComplete="off"
                                value={confirmation}
                                disabled={busy}
                                onChange={(event) => setConfirmation(event.target.value)}
                            />
                        </label>
                        <div className="capsule-data-actions">
                            <button type="button" disabled={busy} onClick={cancel}>Cancel</button>
                            <button
                                type="button"
                                className="capsule-danger"
                                disabled={busy || confirmation !== "DELETE HISTORY"}
                                onClick={clear}
                            >
                                Delete history and pause imports
                            </button>
                        </div>
                    </div>
                ) : (
                    <>
                        <p>
                            Download every imported play as JSON, including skipped plays. Keep your
                            original Spotify ZIP for reimporting.
                        </p>
                        <div className="capsule-data-actions">
                            <button type="button" disabled={busy || !overview.last_day} onClick={() => void run(download)}>
                                Export plays
                            </button>
                            <button
                                type="button"
                                disabled={busy}
                                className="capsule-danger"
                                onClick={() => {
                                    setMessage("");
                                    setError("");
                                    setConfirmation("");
                                    setConfirming(overview.revision);
                                }}
                            >
                                Clear local history…
                            </button>
                        </div>
                    </>
                )}
                {busy && <p role="status">Working…</p>}
                {message && <p role="status">{message}</p>}
                {error && <p role="alert">{error}</p>}
            </div>
        </details>
    );
}
