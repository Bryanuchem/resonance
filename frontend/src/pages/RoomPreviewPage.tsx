interface RoomPreviewPageProps {
    name: string;
    symbol?: string;
    description: string;
}

export function RoomPreviewPage({ name, symbol, description }: RoomPreviewPageProps) {
    return (
        <div className="room-content">
            <header className="room-heading">
                <h1>{name}</h1>
            </header>
            <section className="room-preview" aria-label={name + " status"}>
                {symbol && <span className="preview-symbol" aria-hidden="true">{symbol}</span>}
                <p>{description}</p>
                {symbol && <p className="muted">Coming later</p>}
                <a href="/">Back to Listening Room</a>
            </section>
        </div>
    );
}
