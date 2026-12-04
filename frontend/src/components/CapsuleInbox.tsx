import { useState } from "react";

import { scanCapsuleInbox, type ImportReport } from "../api/timeCapsule";

export function CapsuleInbox({
    reports,
    onRefresh,
}: {
    reports: ImportReport[];
    onRefresh: () => void;
}) {
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const pending = reports.filter((report) => report.status === "review").length;

    async function scan(review?: string) {
        setBusy(true);
        setError("");
        setMessage("");
        try {
            await scanCapsuleInbox(review);
            onRefresh();
            setMessage(review ? "Review saved." : "Inbox scan complete.");
        } catch (failure) {
            setError(failure instanceof Error ? failure.message : "Could not scan the inbox.");
        } finally {
            setBusy(false);
        }
    }

    return (
        <details className="capsule-inbox">
            <summary>Import inbox{pending > 0 && " · " + pending + " to review"}</summary>
            <div className="capsule-inbox-body">
                <p>
                    Request <a href="https://www.spotify.com/account/privacy/">Extended Streaming History</a>
                    {" "}from Spotify. The local backend checks Downloads automatically.
                    For Docker, place the ZIP in <code>imports/time-capsule</code>.
                </p>
                <button type="button" disabled={busy} onClick={() => void scan()}>
                    {busy ? "Checking inbox…" : "Scan inbox"}
                </button>
                {message && <p role="status">{message}</p>}
                {error && <p role="alert">{error}</p>}
                {reports.length > 0 && (
                    <ul className="capsule-reports">
                        {reports.map((report) => (
                            <li key={report.id}>
                                <strong>{report.filename}</strong>
                                <span>
                                    {report.status === "review" ? "Needs review" : "Imported"}
                                    {" · "}{report.imported} new · {report.duplicates} duplicates
                                    {" · "}{report.rejected} rejected
                                </span>
                                {report.issue && <p>{report.issue}</p>}
                                {report.can_import_valid && (
                                    <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => void scan(report.id)}
                                    >
                                        Import valid rows
                                    </button>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </details>
    );
}
