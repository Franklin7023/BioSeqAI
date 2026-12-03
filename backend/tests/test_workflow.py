import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.settings import Settings

API = "/api/v1"


def test_batch_statistics_and_orfs_with_both_models_unavailable(tmp_path):
    settings = Settings(
        promoter_model_dir=tmp_path / "promoter",
        splice_model_dir=tmp_path / "splice",
        promoter_reference_dir=tmp_path / "reference",
    )
    with TestClient(create_app(settings)) as client:
        for method in ("promoters", "splicing"):
            status = client.get(f"{API}/{method}/status")
            assert status.status_code == 200
            assert status.json()["data"]["model_state"] == "missing_artifacts"
            assert status.json()["data"]["chromosomes"] == []
        fasta = "\ufeff>reverse DNA\r\nTTATGCCAT\r\n>RNA\r\nAUGGCUUAAN\r\n>empty\r\n"
        response = client.post(
            f"{API}/sequences/analyze-fasta",
            files={"file": ("batch.fasta", fasta.encode(), "text/plain")},
        )
        assert response.status_code == 200
        first, second, empty = response.json()["data"]["records"]
        assert [(item["molecule"], item["statistics"]["length"]) for item in (first, second)] == [
            ("DNA", 9),
            ("RNA", 10),
        ]
        assert second["statistics"]["unknown_count"] == 1
        assert second["statistics"]["gc_fraction"] == 3 / 9
        assert empty["issues"][0]["code"] == "EMPTY_SEQUENCE"
        for record, frame in [(first, -1), (second, 1)]:
            response = client.post(
                f"{API}/sequences/orfs",
                json={"sequence": record["sequence"], "molecule": record["molecule"]},
            )
            assert response.status_code == 200
            (hit,) = response.json()["data"]["orfs"]
            assert (hit["start"], hit["end"], hit["frame"], hit["protein"]) == (0, 9, frame, "MA")


def test_full_length_sequence_and_dense_orf_page():
    with TestClient(create_app()) as client:
        sequence = "ATG" * 33_332 + "TAAC"
        response = client.post(f"{API}/sequences/analyze", json={"text": sequence})
        (record,) = response.json()["data"]["records"]
        assert record["statistics"]["length"] == 100_000
        response = client.post(f"{API}/sequences/analyze", json={"text": sequence + "C"})
        (record,) = response.json()["data"]["records"]
        assert record["issues"][0]["code"] == "SEQUENCE_TOO_LONG"
        response = client.post(
            f"{API}/sequences/orfs", json={"sequence": sequence, "molecule": "DNA", "offset": 25}
        )
        assert response.status_code == 200
        page = response.json()["data"]
        assert (page["total"], page["offset"], len(page["orfs"])) == (33_332, 25, 25)
        assert page["orfs"][0]["protein"] == "M" * (33_332 - 25)


@pytest.mark.parametrize(("method", "limit"), [("promoters", 8192), ("splicing", 32_768)])
def test_reference_prediction_request_limit_uses_shared_error_envelope(method, limit):
    with TestClient(create_app()) as client:
        response = client.post(f"{API}/{method}/predict", json={"sequence": "A" * limit})
    assert response.status_code == 413
    assert response.json()["error"]["code"] == "HTTP_413"
