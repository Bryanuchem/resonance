import { useEffect, useRef, useState } from "react";

import {
    createDraft, demoDraft, edit, openDraft, travel, saveNamedVersion,
    type PlaylistDraft, type Sequence, type Session,
} from "../utils/playlist";
import { readDrafts, writeDrafts } from "../utils/playlistStorage";
import { readPreference, savePreference } from "../utils/preferences";

const activeKey = "resonance.studio.active";

function startStudio() {
    try {
        const { drafts, raw } = readDrafts();
        const sessions = drafts.length ? drafts.map(openDraft) : [openDraft(demoDraft())];
        const active = sessions.find(({ draft }) => draft.id === readPreference(activeKey));
        return { sessions, activeId: (active ?? sessions[0]).draft.id, raw, error: "" };
    } catch {
        const draft = createDraft("Untitled");
        return {
            sessions: [openDraft(draft)],
            activeId: draft.id,
            raw: null,
            error: "Cannot read local drafts. Export any edits before leaving.",
        };
    }
}

export function usePlaylistStudio() {
    const [initial] = useState(startStudio);
    const [sessions, setSessions] = useState(initial.sessions);
    const [activeId, select] = useState(initial.activeId);
    const [error, setError] = useState(initial.error);
    const raw = useRef(initial.raw);
    const active = sessions.find(({ draft }) => draft.id === activeId)!;
    const spotify = sessions.some(({ draft }) => draft.source === "spotify");

    useEffect(() => {
        if (initial.error) return;
        try {
            raw.current = writeDrafts(sessions.map(({ draft }) => draft), raw.current);
            setError("");
        } catch (error) {
            setError(error instanceof Error && error.name === "Error"
                ? error.message
                : "Save failed. Export your draft before leaving.");
        }
    }, [sessions, initial]);

    useEffect(() => {
        if (active.draft.source === "local") savePreference(activeKey, activeId);
    }, [activeId, active.draft.source]);

    useEffect(() => {
        if (!spotify && !error) return;
        function warn(event: BeforeUnloadEvent) {
            event.preventDefault();
            event.returnValue = true;
        }
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [spotify, error]);

    function update(change: (current: Session) => Session) {
        setSessions((sessions) => sessions.map((session) =>
            session.draft.id === activeId ? change(session) : session,
        ));
    }

    function add(draft: PlaylistDraft) {
        setSessions((sessions) => [...sessions, openDraft(draft)]);
        select(draft.id);
    }

    function remove() {
        const remaining = sessions.filter(({ draft }) => draft.id !== activeId);
        if (!remaining.some(({ draft }) => draft.source === "local")) {
            remaining.push(openDraft(createDraft("Untitled")));
        }
        setSessions(remaining);
        select(remaining[0].draft.id);
    }

    function saveVersion(label: string) {
        update(({ draft, ...history }) => ({
            ...history,
            draft: saveNamedVersion(draft, label),
        }));
    }

    return {
        active, error, select, add, remove, saveVersion,
        drafts: sessions.map(({ draft }) => draft),
        change: (next: Sequence) => update((current) => edit(current, next)),
        undo: () => update((current) => travel(current, "past")),
        redo: () => update((current) => travel(current, "future")),
    };
}
