import pytest
from fastapi.testclient import TestClient

from app import __version__
from app.main import create_app
from app.settings import Settings

HEALTH_URL = "/api/v1/health"
ALLOWED_ORIGIN = "http://127.0.0.1:5173"


@pytest.fixture
def client():
    settings = Settings(cors_origins=(ALLOWED_ORIGIN,), log_level="WARNING")
    with TestClient(create_app(settings)) as test_client:
        yield test_client


def test_health_returns_service_and_version(client):
    response = client.get(HEALTH_URL)

    assert response.status_code == 200
    assert response.json() == {
        "data": {"status": "ok", "service": "BioSeqAI", "version": __version__},
    }


def test_unknown_endpoint_uses_error_envelope(client):
    response = client.get("/api/v1/missing")

    assert response.status_code == 404
    assert response.json() == {"error": {"code": "HTTP_404", "message": "Not Found"}}


def test_method_not_allowed_preserves_allow_header(client):
    response = client.post(HEALTH_URL)

    assert response.status_code == 405
    assert "GET" in response.headers["allow"]
    assert response.json()["error"]["code"] == "HTTP_405"


def test_allowed_origin_can_read_api(client):
    response = client.get(HEALTH_URL, headers={"Origin": ALLOWED_ORIGIN})

    assert response.headers["access-control-allow-origin"] == ALLOWED_ORIGIN


def test_unlisted_origin_is_not_granted_cors_access(client):
    response = client.get(HEALTH_URL, headers={"Origin": "https://example.invalid"})

    assert "access-control-allow-origin" not in response.headers


def test_allowed_origin_can_make_a_preflight_request(client):
    response = client.options(
        HEALTH_URL,
        headers={
            "Origin": ALLOWED_ORIGIN,
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "Content-Type",
        },
    )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == ALLOWED_ORIGIN


def test_request_validation_uses_error_envelope():
    app = create_app(Settings(log_level="WARNING"))

    @app.get("/example/{count}")
    def example(count: int):
        return count

    with TestClient(app) as client:
        response = client.get("/example/invalid")

    assert response.status_code == 422
    assert response.json() == {
        "error": {"code": "VALIDATION_ERROR", "message": "Request validation failed"},
    }
