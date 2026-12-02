import { useState } from "react";

import { capsuleUrl, type HistoryOverview, type HistoryPage } from "../api/timeCapsule";
import { CapsuleHistory } from "../components/CapsuleHistory";
import { CapsuleInbox } from "../components/CapsuleInbox";
import { CapsuleMemories } from "../components/CapsuleMemories";
import { useCapsuleData } from "../hooks/useCapsuleData";
import { formatCapsuleDate, localDate } from "../utils/capsuleDate";

import "./timeCapsule.css";

export function TimeCapsulePage() {
    const [day, setDay] = useState(localDate);
    const [fullHistory, setFullHistory] = useState(false);
    const [dates, setDates] = useState({ start: "", end: "" });
    const [offset, setOffset] = useState(0);
    const [revision, setRevision] = useState(0);
    const overview = useCapsuleData<HistoryOverview>(
        capsuleUrl("/on-this-day", { day }),
        revision,
    );
    const history = useCapsuleData<HistoryPage>(
        fullHistory ? capsuleUrl("/history", { ...dates, offset: String(offset) }) : null,
        revision,
    );
    const active = fullHistory ? history : overview;
    const lastDay = overview?.data?.last_day;

    function refresh() {
        setRevision((current) => current + 1);
    }

    function filterHistory(start: string, end: string) {
        setDates({ start, end });
        setOffset(0);
    }

    function openMemory(date: string) {
        filterHistory(date, date);
        setFullHistory(true);
    }

    return (
        <div className="room-content time-capsule">
            <header className="room-heading">
                <h1>Time Capsule</h1>
                <button type="button" onClick={() => setFullHistory(!fullHistory)}>
                    {fullHistory ? "← On This Day" : "Full history →"}
                </button>
            </header>

            {fullHistory ? (
                <CapsuleHistory
                    data={history?.data}
                    start={dates.start}
                    end={dates.end}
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
                    A stream is one music record in the export, including skips and partial plays.
                    Listening time uses actual time played.
                </p>
                <CapsuleInbox reports={overview?.data?.reports ?? []} onRefresh={refresh} />
            </footer>
        </div>
    );
}
