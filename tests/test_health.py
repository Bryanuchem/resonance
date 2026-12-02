from fastapi.testclient import TestClient

from app.main import app


def test_health_reports_api_available() -> None:
    with TestClient(app, base_url="http://127.0.0.1") as client:
        response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
