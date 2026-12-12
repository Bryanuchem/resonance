from app.database.time_capsule import history_database, history_state, record_history_change
from app.schema.time_capsule import HistoryStatus, Listen


class HistoryChanged(Exception):
    pass


def read_status(database):
    with history_database(database) as connection:
        revision, paused = history_state(connection)
        return HistoryStatus(revision=revision, imports_paused=paused)


def export_history(database):
    payload = bytearray(b"[")
    with history_database(database) as connection:
        rows = connection.execute("SELECT * FROM history_listens ORDER BY ended_at, id")
        for index, row in enumerate(rows):
            if index:
                payload.extend(b",\n")
            listen = Listen.model_validate(dict(row))
            payload.extend(listen.model_dump_json().encode("utf-8"))
    payload.extend(b"]")
    return bytes(payload)


def clear_history(database, expected_revision):
    with history_database(database) as connection:
        connection.execute("BEGIN IMMEDIATE")
        revision, paused = history_state(connection)
        if paused or revision != expected_revision:
            raise HistoryChanged("History changed. Refresh Time Capsule and review it before clearing.")
        connection.execute("DELETE FROM history_listens")
        connection.execute("DELETE FROM history_imports")
        record_history_change(connection, paused=True)


def resume_imports(database, expected_revision):
    with history_database(database) as connection:
        connection.execute("BEGIN IMMEDIATE")
        revision, paused = history_state(connection)
        if not paused or revision != expected_revision:
            raise HistoryChanged("Import settings changed. Refresh Time Capsule before resuming.")
        record_history_change(connection)
