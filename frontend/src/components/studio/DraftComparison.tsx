import { useState } from "react";

import { compareSequences, timingLabel, versionDetail, type PlaylistDraft, type Sequence } from "../../utils/playlist";
import { TrackCredit } from "./TrackSequence";

interface Props { draft: PlaylistDraft; drafts: PlaylistDraft[]; change: (next: Sequence) => void; }

export function DraftComparison({ draft, drafts, change }: Props) {
    const options = [
        ...draft.versions.map((mix, index) => ({
            id: "version-" + index, label: versionDetail(draft, index).label, mix, restore: true,
            savedAt: versionDetail(draft, index).savedAt,
        })).reverse(),
        ...drafts.filter(({ id, source }) => id !== draft.id && source === draft.source)
            .map(({ id, current }) => ({ id, label: "Draft · " + current.name, mix: current, restore: false, savedAt: null })),
    ];
    const [selected, select] = useState("");
    const [changesOnly, setChangesOnly] = useState(false);
    const choice = options.find(({ id }) => id === selected) ?? options[0];

    if (!choice) return <div className="studio-info"><h3>Nothing to compare yet</h3>
        <p>Save a named version or duplicate this draft to compare arrangements.</p></div>;

    const rows = compareSequences(draft.current, choice.mix, choice.restore);
    const counts = ["Added", "Removed", "Moved"].map((status) => rows.filter((row) => row.status === status).length);

    return <>
        <div className="studio-shelf-title"><span className="studio-eyebrow">VERSION HISTORY</span><h3>Compare arrangements</h3></div>
        <div className="studio-compare-options">
            <label>Reference<select aria-label="Compare with" value={choice.id} onChange={(event) => select(event.target.value)}>
                {options.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select></label>
            {choice.savedAt && <small className="studio-hint">Saved {new Date(choice.savedAt).toLocaleString()}</small>}
            {choice.restore && <button className="studio-accent" onClick={() => change(choice.mix)}>Restore version</button>}
        </div>
        <div className="studio-comparison-totals">
            <div><span>Reference</span><strong>{choice.mix.tracks.length} tracks</strong><small>{timingLabel(choice.mix.tracks)}</small></div>
            <div><span>Current</span><strong>{draft.current.tracks.length} tracks</strong><small>{timingLabel(draft.current.tracks)}</small></div>
        </div>
        <div className="studio-diff-counts" aria-label="Comparison totals">
            <span className="is-added">＋ {counts[0]} added</span><span className="is-removed">− {counts[1]} removed</span>
            <span className="is-moved">↕ {counts[2]} moved</span>
        </div>
        <label className="studio-check"><input type="checkbox" checked={changesOnly} onChange={(e) => setChangesOnly(e.target.checked)} />Show changes only</label>
        <p className="studio-hint">Reference → current position. Restore is undoable.</p>
        <ol className="studio-list studio-diff" aria-label="Reference sequence">
            {rows.filter((row) => !changesOnly || row.status !== "Same" || row.edited).map((row, index) =>
                <li key={row.track.id + "-" + index}>
                    <span className={"studio-diff-position is-" + row.status.toLowerCase()}>{row.before ?? "—"} <b>→</b> {row.after ?? "—"}</span>
                    <TrackCredit track={row.track} />
                    <div className={"studio-diff-status is-" + row.status.toLowerCase()}>
                        {row.status}{row.edited && <small>Edited</small>}
                    </div>
                </li>)}
        </ol>
        {changesOnly && !rows.some((row) => row.status !== "Same" || row.edited) && <p className="studio-hint">No track changes.</p>}
    </>;
}
