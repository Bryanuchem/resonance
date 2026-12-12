import sqlite3
from contextlib import contextmanager
from pathlib import Path


@contextmanager
def history_database(path: Path):
    path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(path, timeout=20)
    connection.row_factory = sqlite3.Row
    try:
        connection.executescript("""
            CREATE TABLE IF NOT EXISTS history_listens (
                id TEXT PRIMARY KEY,
                ended_at TEXT NOT NULL,
                title TEXT NOT NULL,
                artist TEXT,
                album TEXT,
                played_ms INTEGER NOT NULL,
                skipped INTEGER
            );
            CREATE INDEX IF NOT EXISTS history_ended_at ON history_listens(ended_at);
            CREATE TABLE IF NOT EXISTS history_imports (
                id TEXT PRIMARY KEY,
                report TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS history_state (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                revision INTEGER NOT NULL,
                imports_paused INTEGER NOT NULL
            );
        """)
        with connection:
            yield connection
    finally:
        connection.close()


def history_state(connection):
    row = connection.execute("SELECT revision, imports_paused FROM history_state WHERE id = 1").fetchone()
    return (row["revision"], bool(row["imports_paused"])) if row else (0, False)


def record_history_change(connection, *, paused=False):
    connection.execute(
        """
        INSERT INTO history_state (id, revision, imports_paused)
        VALUES (1, 1, ?)
        ON CONFLICT(id) DO UPDATE SET
            revision = revision + 1,
            imports_paused = excluded.imports_paused
        """,
        (paused,),
    )
