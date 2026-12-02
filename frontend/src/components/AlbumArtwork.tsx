interface AlbumArtworkProps {
    url: string | null | undefined;
    demo: boolean;
}

export function AlbumArtwork({ url, demo }: AlbumArtworkProps) {
    const [failed, setFailed] = useState<string | null>(null);
    return (
        <div className="artwork">
            {url && failed !== url ? (
                <img src={url} alt="" referrerPolicy="no-referrer" onError={() => setFailed(url)} />
            ) : demo ? (
                <div className="demo-artwork">
                    <span />
                </div>
            ) : (
                <span className="artwork-placeholder" role="img" aria-label="Album artwork unavailable">◉</span>
            )}
        </div>
    );
}
import { useState } from "react";
