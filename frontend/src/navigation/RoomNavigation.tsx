import { useEffect, useRef } from "react";

import { RoomIcon } from "./RoomIcon";
import { rooms } from "./rooms";

interface RoomNavigationProps {
    currentPath: string;
}

export function RoomNavigation({ currentPath }: RoomNavigationProps) {
    const navigation = useRef<HTMLElement>(null);

    useEffect(() => {
        const nav = navigation.current;
        if (!nav || nav.scrollWidth <= nav.clientWidth) return;
        const active = nav.querySelector<HTMLElement>('[aria-current="page"]');
        if (!active) return;
        const offset = active.getBoundingClientRect().left - nav.getBoundingClientRect().left;
        nav.scrollLeft += offset - (nav.clientWidth - active.clientWidth) / 2;
    }, [currentPath]);

    return (
        <nav ref={navigation} className="room-nav" aria-label="Rooms">
            {rooms.map((room) => (
                <a
                    key={room.path}
                    href={room.path}
                    aria-current={currentPath === room.path ? "page" : undefined}
                >
                    <RoomIcon path={room.path} />
                    <span>{room.name}</span>
                </a>
            ))}
        </nav>
    );
}
