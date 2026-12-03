import gzip
import hashlib

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.promoters.reference import REFERENCE_MD5, HumanReference
from app.settings import Settings
from app.splicing.model import FLANK, SpliceModel, WindowSite


@pytest.fixture
def local_reference(tmp_path, monkeypatch):
    bases = "ACCGATGT" * 1800
    archive = tmp_path / "chr7.fa.gz"
    lines = [bases[i : i + 50] for i in range(0, len(bases), 50)]
    archive.write_bytes(gzip.compress(("\n".join([">chr7", *lines]) + "\n").encode()))
    monkeypatch.setitem(REFERENCE_MD5, "chr7", hashlib.md5(archive.read_bytes()).hexdigest())
    return tmp_path


@pytest.mark.parametrize(("strand", "positions"), [("+", [6000, 6010]), ("-", [6010, 6000])])
def test_maps_stranded_site_coordinates(local_reference, monkeypatch, strand, positions):
    def substitute_score(_model, context):
        assert len(context) == FLANK * 2 + 11
        return [WindowSite(0, "donor", 0.9), WindowSite(10, "acceptor", 0.8)]

    monkeypatch.setattr(SpliceModel, "score_window", substitute_score)
    settings = Settings(promoter_reference_dir=local_reference)
    client = TestClient(create_app(settings))
    rna = (
        HumanReference(local_reference).read_interval("chr7", 6000, 6011, strand).replace("T", "U")
    )
    response = client.post(
        "/api/v1/splicing/predict",
        json={
            "chromosome": "chr7",
            "start": 6000,
            "end": 6011,
            "strand": strand,
            "molecule": "RNA",
            "sequence": rna,
        },
    )
    assert response.status_code == 200
    result = response.json()["data"]
    assert result["sequence"] == rna
    assert [site["position"] for site in result["sites"]] == positions
    assert [site["kind"] for site in result["sites"]] == ["donor", "acceptor"]


@pytest.mark.parametrize(
    ("start", "end", "sequence", "code"),
    [
        (6000, 6000, None, "SPLICE_WINDOW_LENGTH"),
        (6000, 11001, None, "SPLICE_WINDOW_LENGTH"),
        (1, 10, None, "SPLICE_CONTEXT_OUT_OF_RANGE"),
        (6000, 6010, "A" * 10, "SPLICE_REFERENCE_MISMATCH"),
    ],
)
def test_predict_validates_window_before_scoring(local_reference, start, end, sequence, code):
    client = TestClient(create_app(Settings(promoter_reference_dir=local_reference)))
    response = client.post(
        "/api/v1/splicing/predict",
        json={
            "chromosome": "chr7",
            "start": start,
            "end": end,
            "strand": "+",
            "sequence": sequence,
        },
    )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == code


def test_unavailable_model_and_reference(local_reference):
    settings = Settings(
        promoter_reference_dir=local_reference, splice_model_dir=local_reference / "missing"
    )
    client = TestClient(create_app(settings))
    assert (
        client.get("/api/v1/splicing/status").json()["data"]["model_state"] == "missing_artifacts"
    )
    payload = {"chromosome": "chr7", "start": 6000, "end": 6010, "strand": "+"}
    response = client.post("/api/v1/splicing/predict", json=payload)
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "SPLICE_MODEL_UNAVAILABLE"
    response = client.post("/api/v1/splicing/predict", json={**payload, "chromosome": "chr1"})
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "SPLICE_REFERENCE_UNAVAILABLE"


def test_real_ensemble_scores_both_strands():
    settings = Settings()
    if (
        SpliceModel(settings.splice_model_dir).availability() != "configured"
        or "chr7" not in HumanReference(settings.promoter_reference_dir).available_chromosomes()
    ):
        pytest.skip("The optional OpenSpliceAI ensemble and UCSC chr7 are required.")
    client = TestClient(create_app(settings))
    cases = [
        (290169, 291488, "+", [(290275, "donor"), (290652, "acceptor")]),
        (1567331, 1570032, "-", [(1569123, "donor"), (1567849, "acceptor")]),
    ]
    for start, end, strand, labels in cases:
        response = client.post(
            "/api/v1/splicing/predict",
            json={"chromosome": "chr7", "start": start, "end": end, "strand": strand},
        )
        assert response.status_code == 200
        data = response.json()["data"]
        observed = {(site["position"], site["kind"]): site["score"] for site in data["sites"]}
        assert all(observed.get(label, 0) > 0.9 for label in labels)
