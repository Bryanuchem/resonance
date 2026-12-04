from hashlib import file_digest
from pathlib import Path
from zipfile import BadZipFile, ZipFile

from app.database.time_capsule import history_database
from app.schema.time_capsule import ImportReport
from app.service.spotify_history import HistoryArchiveError, history_members, read_history_archive


class ReviewUnavailable(ValueError):
    pass


def downloaded_archives(downloads: Path):
    for path in sorted(downloads.glob("*")):
        if path.suffix.lower() != ".zip" or not path.is_file() or path.is_symlink():
            continue
        try:
            with ZipFile(path) as archive:
                if history_members(archive):
                    yield path
        except (OSError, BadZipFile):
            # Ignore unrelated archives and retry downloads that are still being written.
            continue


def scan_inbox(
    inbox: Path | None,
    database: Path,
    approve: str | None = None,
    downloads: Path | None = None,
):
    paths = []
    if inbox is not None:
        inbox.mkdir(parents=True, exist_ok=True)
        paths.extend(sorted(inbox.glob("*")))
    if downloads is not None and downloads != inbox:
        paths.extend(downloaded_archives(downloads))
    with history_database(database) as connection:
        for path in paths:
            if path.suffix.lower() != ".zip" or not path.is_file() or path.is_symlink():
                continue

            try:
                with path.open("rb") as source:
                    identifier = file_digest(source, "sha256").hexdigest()
                    if approve and approve != identifier:
                        continue
                    connection.execute("BEGIN IMMEDIATE")
                    existing = connection.execute(
                        "SELECT report FROM history_imports WHERE id = ?", (identifier,),
                    ).fetchone()
                    if approve and (
                        not existing
                        or not ImportReport.model_validate_json(existing["report"]).can_import_valid
                    ):
                        raise ReviewUnavailable("This batch has no valid rows awaiting approval.")
                    if existing and not approve:
                        connection.rollback()
                        continue
                    source.seek(0)
                    import_archive(connection, source, identifier, path.name, approve is not None)
                    if approve:
                        return
            except OSError:
                connection.rollback()
                # A file may be locked or moved while being delivered. The next scan retries it.
                continue
    if approve:
        raise ReviewUnavailable("The original archive is no longer in the inbox or Downloads.")


def import_archive(connection, source, identifier, filename, approve):
    report = ImportReport(
        id=identifier, filename=filename, status="review", imported=0, duplicates=0, rejected=0,
    )
    try:
        records, rejected = read_history_archive(source)
    except HistoryArchiveError as error:
        report.issue = str(error)
    else:
        report.rejected = rejected
        if rejected and not approve:
            report.issue = "Some music records could not be validated."
            report.can_import_valid = bool(records)
        else:
            before = connection.total_changes
            connection.executemany(
                """
                INSERT INTO history_listens (id, ended_at, title, artist, album, played_ms, skipped)
                VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING
                """,
                (
                    (key, item.ended_at.isoformat(), item.title, item.artist,
                     item.album, item.played_ms, item.skipped)
                    for key, item in records
                ),
            )
            report.imported = connection.total_changes - before
            report.duplicates = len(records) - report.imported
            report.status = "imported"

    connection.execute(
        """
        INSERT INTO history_imports (id, report) VALUES (?, ?)
        ON CONFLICT(id) DO UPDATE SET report = excluded.report
        """,
        (identifier, report.model_dump_json()),
    )
    connection.commit()
