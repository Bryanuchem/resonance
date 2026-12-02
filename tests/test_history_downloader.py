from io import BytesIO
from zipfile import ZipFile

import pytest

from scripts import download_spotify_history as downloader


def test_download_publishes_only_complete_history_archives(tmp_path, monkeypatch):
    inbox = tmp_path / "inbox"
    url = "https://www.spotify.com/example-download"
    contents = BytesIO()
    with ZipFile(contents, "w") as archive:
        archive.writestr("Streaming_History_Audio_2025_0.json", "[]")
    payload = contents.getvalue()

    class FakeOpener:
        def open(self, requested_url, *, timeout):
            assert requested_url == url
            assert timeout > 0
            assert not list(inbox.glob("*.part"))
            return BytesIO(payload)

    monkeypatch.setattr(downloader, "build_opener", lambda *_: FakeOpener())
    downloader.download(url, inbox)
    downloader.download(url, inbox)
    paths = list(inbox.iterdir())
    assert len(paths) == 1
    assert paths[0].suffix == ".zip"
    assert paths[0].read_bytes() == payload

    payload = b"<html>Sign in</html>"
    with pytest.raises(downloader.BadZipFile):
        downloader.download(url, inbox)
    assert list(inbox.iterdir()) == paths


@pytest.mark.parametrize("url", [
    "http://www.spotify.com/export",
    "https://www.spotify.com.invalid/export",
    "https://other.example/export",
    "https://token@spotify.com/export",
])
def test_download_link_must_be_a_spotify_https_url(url):
    with pytest.raises(ValueError):
        downloader.require_spotify_url(url)
