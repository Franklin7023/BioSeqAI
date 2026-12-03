import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.settings import Settings

PASTE = "/api/v1/sequences/analyze"
UPLOAD = "/api/v1/sequences/analyze-fasta"


@pytest.fixture
def client():
    with TestClient(create_app(Settings(log_level="WARNING"))) as test_client:
        yield test_client


def test_paste_json_returns_statistics(client):
    response = client.post(PASTE, json={"text": "acgttnnry"})

    assert response.status_code == 200
    record = response.json()["data"]["records"][0]
    assert record["sequence"] == "ACGTTNNRY"
    assert record["statistics"]["gc_fraction"] == pytest.approx(0.4)


def test_multipart_returns_individual_results(client):
    response = client.post(
        UPLOAD,
        files={"file": ("batch.fa", b">dna\nACT\n>rna\nAUU\n>no-bases\n", "text/plain")},
    )

    assert response.status_code == 200
    batch = response.json()["data"]
    assert batch["input_format"] == "fasta"
    assert [row["status"] for row in batch["records"]] == ["valid", "valid", "invalid"]
    assert [row["molecule"] for row in batch["records"][:2]] == ["DNA", "RNA"]
    assert batch["records"][-1]["issues"][0]["code"] == "EMPTY_SEQUENCE"


@pytest.mark.parametrize(
    ("content", "code"),
    [(b"ACGT", "INVALID_FASTA"), (b"", "EMPTY_INPUT"), (b">x\nAC\xff", "INVALID_ENCODING")],
)
def test_upload_rejects_malformed_file_content(client, content, code):
    response = client.post(UPLOAD, files={"file": ("bad.fa", content, "text/plain")})

    assert response.status_code == 422
    assert response.json()["error"]["code"] == code


def test_paste_rejects_bad_molecule(client):
    response = client.post(PASTE, json={"text": "ACG", "molecule": "protein"})

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


@pytest.mark.parametrize(
    ("route", "body"),
    [
        (PASTE, {"json": {"text": "A" * 300}}),
        (UPLOAD, {"files": {"file": ("large.fa", b">large\n" + b"A" * 300, "text/plain")}}),
    ],
)
def test_request_size_is_limited_at_transport_boundary(route, body):
    limits = Settings(sequence_max_request_bytes=256, log_level="WARNING")
    with TestClient(create_app(limits)) as client:
        response = client.post(route, **body)

    assert response.status_code == 413
    assert response.json()["error"]["code"] == "HTTP_413"


def test_request_limit_applies_without_content_length():
    limits = Settings(sequence_max_request_bytes=256, log_level="WARNING")
    chunks = iter([b'{"text":"', b"A" * 300, b'"}'])
    with TestClient(create_app(limits)) as client:
        response = client.post(PASTE, content=chunks, headers={"Content-Type": "application/json"})

    assert response.status_code == 413
    assert response.json()["error"]["code"] == "HTTP_413"
