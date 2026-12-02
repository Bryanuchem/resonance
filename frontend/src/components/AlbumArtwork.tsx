interface AlbumArtworkProps {
    url: string | null | undefined;
    demo: boolean;
}

export function AlbumArtwork({ url, demo }: AlbumArtworkProps) {
    return (
        <div className="artwork" aria-hidden="true">
            {url ? (
                <img src={url} alt="" referrerPolicy="no-referrer" />
            ) : demo ? (
                <div className="demo-artwork">
                    <span />
                </div>
            ) : (
                <span className="artwork-placeholder">◉</span>
            )}
        </div>
    );
}
