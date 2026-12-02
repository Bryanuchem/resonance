from contextlib import contextmanager
from pathlib import Path

import duckdb


@contextmanager
def observatory_data(dataset: Path):
    with duckdb.connect(config={"threads": 2}) as connection:
        if dataset.is_file():
            connection.read_parquet(str(dataset)).create_view("community_listens")
        else:
            connection.execute("""
                CREATE VIEW community_listens AS
                SELECT
                    NULL::DATE AS day,
                    NULL::UUID AS artist_id,
                    NULL::VARCHAR AS artist_name,
                    NULL::UUID AS recording_id,
                    NULL::VARCHAR AS recording_name,
                    NULL::SMALLINT AS recording_year,
                    NULL::UUID AS album_id,
                    NULL::VARCHAR AS album_name,
                    NULL::SMALLINT AS album_year,
                    NULL::BIGINT AS listens
                WHERE FALSE
            """)
        yield connection
