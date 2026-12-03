import gzip
import hashlib

import pytest
from Bio.Seq import reverse_complement
from fastapi.testclient import TestClient

from app.main import create_app
from app.promoters.model import ARTIFACTS, PromoterModel
from app.promoters.reference import REFERENCE_MD5, HumanReference, ReferenceUnavailable
from app.sequences.analysis import SequenceInputError
from app.settings import Settings


@pytest.fixture
def reference(tmp_path, monkeypatch):
    bases = ("ACCTGGTAA" * 50) + "N" * 30
    archive = tmp_path / "chr22.fa.gz"
    lines = [bases[i : i + 50].lower() for i in range(0, len(bases), 50)]
    archive.write_bytes(gzip.compress(("\n".join([">chr22", *lines]) + "\n").encode()))
    monkeypatch.setitem(REFERENCE_MD5, "chr22", hashlib.md5(archive.read_bytes()).hexdigest())
    return tmp_path, bases


@pytest.mark.parametrize("strand", ["+", "-"])
def test_reference_line_and_strand_coordinates(reference, strand):
    directory, bases = reference
    observed = HumanReference(directory).window("chr22", 83, strand)
    expected = bases[83:383]
    assert observed == (reverse_complement(expected) if strand == "-" else expected)


@pytest.mark.parametrize(
    ("chromosome", "start", "code"),
    [
        ("chr22", 151, "PROMOTER_AMBIGUOUS"),
        ("chr22", 181, "PROMOTER_OUT_OF_RANGE"),
        ("chrM", 0, "PROMOTER_CHROMOSOME"),
    ],
)
def test_reference_validation(reference, chromosome, start, code):
    directory, _ = reference
    with pytest.raises(SequenceInputError) as error:
        HumanReference(directory).window(chromosome, start, "+")
    assert error.value.code == code


def test_reference_rejects_a_modified_archive(reference):
    directory, _ = reference
    with (directory / "chr22.fa.gz").open("ab") as file:
        file.write(b"extra")
    with pytest.raises(ReferenceUnavailable):
        HumanReference(directory).window("chr22", 0, "+")


def test_api_reports_unavailable_assets(reference):
    directory, _ = reference
    client = TestClient(
        create_app(
            Settings(promoter_model_dir=directory / "missing", promoter_reference_dir=directory)
        )
    )
    assert (
        client.get("/api/v1/promoters/status").json()["data"]["model_state"] == "missing_artifacts"
    )
    body = {"chromosome": "chr22", "start": 0, "strand": "+"}
    response = client.post("/api/v1/promoters/predict", json=body)
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "PROMOTER_MODEL_UNAVAILABLE"
    response = client.post("/api/v1/promoters/predict", json={**body, "chromosome": "chr21"})
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "PROMOTER_REFERENCE_UNAVAILABLE"


def test_api_rejects_mismatched_sequence_before_scoring(reference):
    directory, _ = reference
    client = TestClient(create_app(Settings(promoter_reference_dir=directory)))
    response = client.post(
        "/api/v1/promoters/predict",
        json={"chromosome": "chr22", "start": 1, "strand": "+", "sequence": "C" * 300},
    )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "PROMOTER_REFERENCE_MISMATCH"


def test_model_rejects_corrupt_artifacts(tmp_path):
    for name in ARTIFACTS:
        (tmp_path / name).write_bytes(b"invalid")
    model = PromoterModel(tmp_path)
    if model.availability() == "missing_dependencies":
        pytest.skip("Optional promoter dependencies are not installed.")
    with pytest.raises(ValueError, match="integrity"):
        model._load()


def test_real_checkpoint_accepts_verified_reference():
    settings = Settings()
    model = PromoterModel(settings.promoter_model_dir)
    reference = HumanReference(settings.promoter_reference_dir)
    if model.availability() != "configured" or "chr22" not in reference.available_chromosomes():
        pytest.skip("Local GENA-LM checkpoint and UCSC chr22 are optional.")
    client = TestClient(create_app(settings))
    start = 16_821_625
    sequence = reference.window("chr22", start, "-")
    response = client.post(
        "/api/v1/promoters/predict",
        json={"chromosome": "chr22", "start": start, "strand": "-", "sequence": sequence},
    )
    assert response.status_code == 200
    result = response.json()["data"]
    assert (result["start"], result["end"], result["strand"]) == (start, start + 300, "-")
    assert result["sequence"] == sequence
    assert result["promoter_probability"] == pytest.approx(0.7650036, abs=1e-4)
    assert result["classification"] == "candidate"
