import { RoomShell } from "../components/RoomShell";
import { futureRooms, listeningRoom, timeCapsule } from "../navigation/rooms";
import { ListeningRoomPage } from "../pages/ListeningRoomPage";
import { RoomPreviewPage } from "../pages/RoomPreviewPage";
import { TimeCapsulePage } from "../pages/TimeCapsulePage";

export function AppRoutes() {
    const path = window.location.pathname.replace(/\/+$/, "") || "/";
    const room = futureRooms.find((candidate) => candidate.path === path);
    let page = (
        <RoomPreviewPage
            name="Room not found"
            description="This address doesn’t match a room."
        />
    );

    if (path === listeningRoom.path) {
        page = <ListeningRoomPage />;
    } else if (path === timeCapsule.path) {
        page = <TimeCapsulePage />;
    } else if (room) {
        page = <RoomPreviewPage {...room} />;
    }

    return <RoomShell currentPath={path}>{page}</RoomShell>;
}
