import { rooms } from "./rooms";

interface RoomNavigationProps {
    currentPath: string;
}

export function RoomNavigation({ currentPath }: RoomNavigationProps) {
    return (
        <nav className="room-nav" aria-label="Rooms">
            {rooms.map((room) => (
                <a
                    key={room.path}
                    href={room.path}
                    aria-current={currentPath === room.path ? "page" : undefined}
                >
                    <span className="room-symbol" aria-hidden="true">{room.symbol}</span>
                    <span>{room.name}</span>
                </a>
            ))}
        </nav>
    );
}
