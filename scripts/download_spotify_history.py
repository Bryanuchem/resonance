"""Download an already-issued Spotify history ZIP into the local Time Capsule inbox."""

import argparse
import os
import tempfile
import time
from getpass import getpass
from hashlib import sha256
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, build_opener
from zipfile import BadZipFile, ZipFile

DEFAULT_INBOX = Path(__file__).resolve().parents[1] / "imports" / "time-capsule"
MAX_DOWNLOAD_BYTES = 256 * 1024 * 1024
RETRYABLE_STATUS = {429, 500, 502, 503, 504}


def require_spotify_url(url):
    parsed = urlsplit(url)
    host = parsed.hostname or ""
    if (
        parsed.scheme != "https"
        or parsed.username is not None
        or parsed.password is not None
        or parsed.port not in (None, 443)
        or not (host == "spotify.com" or host.endswith(".spotify.com"))
    ):
        raise ValueError("Use an HTTPS Spotify download URL.")


class SpotifyRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        require_spotify_url(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def download(url, inbox):
    require_spotify_url(url)
    inbox.mkdir(parents=True, exist_ok=True)
    opener = build_opener(SpotifyRedirects())
    temporary_path = None
    try:
        with (
            opener.open(url, timeout=20) as response,
            tempfile.NamedTemporaryFile(
                dir=inbox, suffix=".part", delete=False,
            ) as output,
        ):
            temporary_path = Path(output.name)
            downloaded = 0
            digest = sha256()
            while chunk := response.read(1024 * 1024):
                downloaded += len(chunk)
                if downloaded > MAX_DOWNLOAD_BYTES:
                    raise ValueError("The download exceeds the 256 MiB archive limit.")
                output.write(chunk)
                digest.update(chunk)

        with ZipFile(temporary_path) as archive:
            if not any(
                Path(name).name.lower().startswith("streaming_history_audio_")
                and name.lower().endswith(".json")
                for name in archive.namelist()
            ):
                raise ValueError("This ZIP does not contain extended streaming history.")
        filename = f"spotify-extended-history-{digest.hexdigest()[:24]}.zip"
        temporary_path.replace(inbox / filename)
    finally:
        if temporary_path is not None:
            temporary_path.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--inbox", type=Path, default=os.getenv("RESONANCE_HISTORY_INBOX", DEFAULT_INBOX))
    parser.add_argument("--attempts", type=int, choices=range(1, 6), default=3)
    arguments = parser.parse_args()
    url = os.getenv("RESONANCE_SPOTIFY_EXPORT_URL") or getpass("Spotify export URL: ")
    for attempt in range(arguments.attempts):
        try:
            download(url.strip(), arguments.inbox)
        except HTTPError as error:
            if error.code not in RETRYABLE_STATUS or attempt == arguments.attempts - 1:
                parser.exit(1, f"Spotify returned HTTP {error.code}. Check the export in your browser.\n")
        except (URLError, TimeoutError):
            if attempt == arguments.attempts - 1:
                parser.exit(1, "The download connection failed. Try again later.\n")
        except BadZipFile:
            parser.exit(1, "Spotify did not return a ZIP. Download it in your browser if sign-in is required.\n")
        except ValueError as error:
            parser.exit(1, f"{error}\n")
        except OSError:
            parser.exit(1, "Could not write the archive to the configured inbox.\n")
        else:
            print("Saved the extended history ZIP to the Time Capsule inbox.")
            return
        time.sleep(2 ** attempt)


if __name__ == "__main__":
    main()
