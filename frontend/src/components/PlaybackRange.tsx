import { useEffect, useId, useRef, useState, type CSSProperties } from "react";

import { PlayerIcon } from "./PlayerIcon";

interface PlaybackRangeProps {
    label: string;
    value: number;
    maximum: number;
    formatValue: (value: number) => string;
    endLabel?: string;
    variant: "timeline" | "volume";
    disabled: boolean;
    onCommit: (value: number) => void;
}

export function PlaybackRange({
    label,
    value,
    maximum,
    formatValue,
    endLabel,
    variant,
    disabled,
    onCommit,
}: PlaybackRangeProps) {
    const id = useId();
    const dragging = useRef(false);
    const timer = useRef<number | undefined>(undefined);
    const [draft, setDraft] = useState<number | null>(null);
    const displayed = Math.min(maximum, draft ?? value);
    const fill = maximum > 0 ? (displayed / maximum) * 100 : 0;
    const trackStyle = { "--range-fill": `${fill}%` } as CSSProperties;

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
        <div className={`playback-range playback-range--${variant}`}>
            {variant === "volume" ? (
                <label className="range-icon" htmlFor={id} title={label}>
                    <PlayerIcon name="volume" />
                    <span className="player-sr-only">{label}</span>
                </label>
            ) : (
                <label className="player-sr-only" htmlFor={id}>{label}</label>
            )}
            {variant === "timeline" && (
                <span className="range-time" aria-hidden="true">{formatValue(displayed)}</span>
            )}
            <input
                id={id}
                type="range"
                min={0}
                max={maximum}
                value={displayed}
                style={trackStyle}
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
            <span className="range-time" aria-hidden="true">
                {variant === "timeline" ? endLabel : formatValue(displayed)}
            </span>
        </div>
    );
}
