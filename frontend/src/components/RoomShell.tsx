import type { ReactNode } from "react";

import { RoomNavigation } from "../navigation/RoomNavigation";

import "./roomShell.css";

interface RoomShellProps {
    currentPath: string;
    children: ReactNode;
}

export function RoomShell({ currentPath, children }: RoomShellProps) {
    return (
        <div className="app-shell">
            <a className="skip-link" href="#room-content">Skip to room</a>
            <aside className="app-sidebar">
                <a className="brand" href="/">
                    <span className="brand-mark" aria-hidden="true">
                        <i /><i /><i /><i />
                    </span>
                    Resonance
                </a>
                <RoomNavigation currentPath={currentPath} />
            </aside>
            <main className="app-main" id="room-content" tabIndex={-1}>
                {children}
            </main>
        </div>
    );
}
