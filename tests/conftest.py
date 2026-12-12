from dataclasses import replace

import pytest

from app.workers import time_capsule


@pytest.fixture(autouse=True)
def isolate_history_workers(monkeypatch, tmp_path):
    """Starting TestClient must never scan the developer's Downloads folder."""
    settings = replace(
        time_capsule.settings,
        history_downloads=None,
        history_inbox=tmp_path / "scheduled-inbox",
        history_database=tmp_path / "scheduled-history.sqlite",
    )
    monkeypatch.setattr(time_capsule, "settings", settings)
