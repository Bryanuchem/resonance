import { useState } from "react";

import { trackKey, type PlaylistDraft, type Sequence } from "../../utils/playlist";
import { TrackCredit } from "./TrackSequence";

interface Props {
    draft: PlaylistDraft;
    drafts: PlaylistDraft[];
    change: (next: Sequence) => void;
}

export function DraftComparison({ draft, drafts, change }: Props) {
    const options = [
        ...draft.versions.map((mix, index) => ({
            id: `version-${index}`,
            label: `Version ${index + 1} · ${mix.name}`,
            mix,
            restore: true,
        })).reverse(),
        ...drafts.filter(({ id, source }) => id !== draft.id && source === draft.source)
            .map(({ id, current }) => ({
                id,
                label: `Draft · ${current.name}`,
                mix: current,
                restore: false,
            })),
    ];
    const [selected, select] = useState("");
    const choice = options.find(({ id }) => id === selected) ?? options[0];

    if (!choice) return <p>Save a version or create another draft of this type to compare orders.</p>;

    const current = draft.current.tracks;
    const reference = choice.mix.tracks;
    const positions = new Map<string, number[]>();
    current.forEach((track, index) => {
        const key = trackKey(track);
        const matches = positions.get(key) ?? [];
        matches.push(index + 1);
        positions.set(key, matches);
    });

    return (
        <>
            <div className="studio-actions">
                <select
                    aria-label="Compare with"
                    value={choice.id}
                    onChange={(event) => select(event.target.value)}
                >
                    {options.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
                </select>
                {choice.restore && (
                    <button onClick={() => change(choice.mix)}>Restore version</button>
                )}
            </div>
            <p className="studio-hint">
                {reference.length} tracks · {choice.mix.candidates.length} candidates.
                {" "}Positions on the right refer to your current sequence.
            </p>
            <ol className="studio-list" aria-label="Reference sequence">
                {reference.map((track, index) => {
                    const position = positions.get(trackKey(track))?.shift();
                    return (
                        <li key={track.id}>
                            <span className="studio-index">{index + 1}</span>
                            <TrackCredit track={track} />
                            <small>{!position ? "Absent" : position === index + 1 ? "Same" : `Now #${position}`}</small>
                        </li>
                    );
                })}
            </ol>
        </>
    );
}
