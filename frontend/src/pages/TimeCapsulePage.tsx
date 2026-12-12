import { useCallback, useState } from "react";

import { capsuleUrl, type HistoryFilters, type HistoryOverview, type HistoryPage } from "../api/timeCapsule";
import { CapsuleDataControls } from "../components/CapsuleDataControls";
import { CapsuleHistory } from "../components/CapsuleHistory";
import { CapsuleInbox } from "../components/CapsuleInbox";
import { CapsuleMemories } from "../components/CapsuleMemories";
import { useCapsuleData, useCapsuleUpdates } from "../hooks/useCapsuleData";
import { formatCapsuleDate, localDate } from "../utils/capsuleDate";

import "./timeCapsule.css";

const allHistory: HistoryFilters = { start: "", end: "", artist: "", compare: "" };

export function TimeCapsulePage() {
    const [day, setDay] = useState(localDate);
    const [fullHistory, setFullHistory] = useState(false);
    const [filters, setFilters] = useState(allHistory);
    const [offset, setOffset] = useState(0);
    const [revision, setRevision] = useState(0);
    const overview = useCapsuleData<HistoryOverview>(
        capsuleUrl("/on-this-day", { day }),
        revision,
    );
    const history = useCapsuleData<HistoryPage>(
        fullHistory ? capsuleUrl("/history", { ...filters, offset: String(offset) }) : null,
        revision,
    );
    const active = fullHistory ? history : overview;
    const lastDay = overview?.data?.last_day;

    const refresh = useCallback(() => {
        setRevision((current) => current + 1);
    }, []);
    useCapsuleUpdates(overview?.data?.revision, refresh);

    function filterHistory(next: HistoryFilters) {
        setFilters(next);
        setOffset(0);
    }

    function openMemory(date: string) {
        filterHistory({ ...allHistory, start: date, end: date });
        setFullHistory(true);
    }

    return (
        <div className="room-content time-capsule">
            <header className="room-heading">
                <h1>Time Capsule</h1>
            </header>
            <div className="capsule-views" role="group" aria-label="Time Capsule view">
                <button type="button" aria-pressed={!fullHistory} onClick={() => setFullHistory(false)}>
                    On This Day
                </button>
                <button type="button" aria-pressed={fullHistory} onClick={() => {
                    if (!fullHistory) filterHistory(allHistory);
                    setFullHistory(true);
                }}>
                    Full History
                </button>
            </div>

            {fullHistory ? (
                <CapsuleHistory
                    data={history?.data}
                    filters={filters}
                    onFilter={filterHistory}
                    onPage={setOffset}
                />
            ) : (
                <CapsuleMemories
                    day={day}
                    overview={overview?.data}
                    onDate={setDay}
                    onHistory={openMemory}
                />
            )}

            {!active && <p role="status" className="capsule-empty">Loading listening history…</p>}
            {active?.error && (
                <div className="capsule-empty" role="alert">
                    <p>{active.error}</p>
                    <button type="button" onClick={refresh}>Retry</button>
                </div>
            )}

            <footer className="capsule-footer">
                {lastDay && (
                    <p>History through <time dateTime={lastDay}>{formatCapsuleDate(lastDay)}</time></p>
                )}
                <p>
                    Play counts include skips and partial plays.
                    Listening time uses actual time played.
                </p>
                {overview?.data?.imports_paused ? (
                    <p>Imports are paused. Open Data controls to resume.</p>
                ) : (
                    <CapsuleInbox reports={overview?.data?.reports ?? []} onRefresh={refresh} />
                )}
                <CapsuleDataControls
                    overview={overview?.data}
                    onRefresh={refresh}
                    onClear={() => {
                        filterHistory(allHistory);
                        setFullHistory(false);
                        refresh();
                    }}
                />
            </footer>
        </div>
    );
}
