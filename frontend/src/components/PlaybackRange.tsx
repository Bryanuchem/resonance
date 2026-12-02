import { useEffect, useId, useRef, useState } from "react";

interface PlaybackRangeProps {
    label: string;
    value: number;
    maximum: number;
    formatValue: (value: number) => string;
    endLabel?: string;
    disabled: boolean;
    onCommit: (value: number) => void;
}

export function PlaybackRange({
    label,
    value,
    maximum,
    formatValue,
    endLabel,
    disabled,
    onCommit,
}: PlaybackRangeProps) {
    const id = useId();
    const dragging = useRef(false);
    const timer = useRef<number | undefined>(undefined);
    const [draft, setDraft] = useState<number | null>(null);
    const displayed = Math.min(maximum, draft ?? value);

    useEffect(() => () => window.clearTimeout(timer.current), []);

    function cancel() {
        window.clearTimeout(timer.current);
        dragging.current = false;
        setDraft(null);
    }

    function commit(next: number) {
        cancel();
        if (!disabled && next !== Math.min(value, maximum)) {
            onCommit(next);
        }
    }

    function preview(next: number) {
        setDraft(next);
        window.clearTimeout(timer.current);

        if (!dragging.current) {
            timer.current = window.setTimeout(() => commit(next), 250);
        }
    }

    return (
        <div className="playback-range">
            <label htmlFor={id}>{label}</label>
            <input
                id={id}
                type="range"
                min={0}
                max={maximum}
                value={displayed}
                aria-valuetext={formatValue(displayed)}
                disabled={disabled}
                onChange={(event) => preview(event.currentTarget.valueAsNumber)}
                onPointerDown={() => {
                    window.clearTimeout(timer.current);
                    dragging.current = true;
                }}
                onPointerUp={(event) => commit(event.currentTarget.valueAsNumber)}
                onPointerCancel={cancel}
                onBlur={() => {
                    if (draft !== null) {
                        commit(draft);
                    }
                }}
            />
            <div className="range-labels" aria-hidden="true">
                <span>{formatValue(displayed)}</span>
                {endLabel && <span>{endLabel}</span>}
            </div>
        </div>
    );
}
