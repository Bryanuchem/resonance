import { lazy, Suspense } from "react";

import { RoomShell } from "../components/RoomShell";
import {
    arcade,
    listeningRoom,
    musicUniverse,
    observatory,
    playlistStudio,
    timeCapsule,
} from "../navigation/rooms";
import { ListeningRoomPage } from "../pages/ListeningRoomPage";
import { RoomPreviewPage } from "../pages/RoomPreviewPage";
import { TimeCapsulePage } from "../pages/TimeCapsulePage";

const pages = [
    { ...listeningRoom, Page: ListeningRoomPage },
    { ...timeCapsule, Page: TimeCapsulePage },
    {
        ...observatory,
        Page: lazy(async () => ({
            default: (await import("../pages/ObservatoryPage")).ObservatoryPage,
        })),
    },
    {
        ...playlistStudio,
        Page: lazy(async () => ({
            default: (await import("../pages/PlaylistStudioPage")).PlaylistStudioPage,
        })),
    },
    {
        ...musicUniverse,
        Page: lazy(async () => ({
            default: (await import("../pages/MusicUniversePage")).MusicUniversePage,
        })),
    },
    {
        ...arcade,
        Page: lazy(async () => ({
            default: (await import("../pages/ArcadePage")).ArcadePage,
        })),
    },
];

export function AppRoutes() {
    const path = window.location.pathname.replace(/\/+$/, "") || "/";
    const room = pages.find((candidate) => candidate.path === path);

    return (
        <RoomShell currentPath={path}>
            <title>{(room?.name ?? "Room not found") + " · Resonance"}</title>
            {room ? (
                <Suspense fallback={<p className="room-content" role="status">Loading {room.name}…</p>}>
                    <room.Page />
                </Suspense>
            ) : (
                <RoomPreviewPage name="Room not found" description="This address doesn’t match a room." />
            )}
        </RoomShell>
    );
}
