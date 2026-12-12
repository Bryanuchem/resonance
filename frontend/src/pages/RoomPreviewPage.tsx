interface RoomPreviewPageProps {
    name: string;
    description: string;
}

export function RoomPreviewPage({ name, description }: RoomPreviewPageProps) {
    return (
        <div className="room-content">
            <header className="room-heading">
                <h1>{name}</h1>
            </header>
            <section className="room-preview" aria-label={name + " status"}>
                <p>{description}</p>
                <a href="/">Back to Listening Room</a>
            </section>
        </div>
    );
}
