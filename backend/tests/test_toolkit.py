import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.sequences.toolkit import codon_usage, complement_sequence, translate_sequence
from app.settings import Settings


@pytest.fixture
def client():
    with TestClient(create_app()) as test_client:
        yield test_client


@pytest.mark.parametrize(
    ("sequence", "molecule", "paired", "reverse"),
    [
        ("ATGC", "DNA", "TACG", "GCAT"),
        ("AUGCRYN", "RNA", "UACGYRN", "NRYGCAU"),
        ("ATGCRYN", "DNA", "TACGYRN", "NRYGCAT"),
        ("N", "RNA", "N", "N"),
    ],
)
def test_complement_sequences(sequence, molecule, paired, reverse):
    result = complement_sequence(sequence, molecule)
    assert (result.original, result.complement, result.reverse_complement) == (
        sequence,
        paired,
        reverse,
    )


def test_complement_api_normalizes_and_infers_rna(client):
    response = client.post("/api/v1/toolkit/reverse-complement", json={"sequence": " augc\n"})
    assert response.status_code == 200
    assert response.json()["data"] == {
        "molecule": "RNA",
        "original": "AUGC",
        "complement": "UACG",
        "reverse_complement": "GCAU",
    }


@pytest.mark.parametrize(
    ("body", "code"),
    [
        ({"sequence": ""}, "EMPTY_SEQUENCE"),
        ({"sequence": "AT!G"}, "INVALID_BASES"),
        ({"sequence": "ATUG"}, "MIXED_T_U"),
        ({"sequence": "AUG", "molecule": "DNA"}, "MOLECULE_CONFLICT"),
        ({"sequence": "ACGN"}, "MOLECULE_REQUIRED"),
    ],
)
def test_toolkit_uses_shared_input_validation(client, body, code):
    response = client.post("/api/v1/toolkit/reverse-complement", json=body)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == code


@pytest.mark.parametrize(
    ("dna", "strand"),
    [("ATGGCTTTTTAA", "coding"), ("TTAAAAAGCCAT", "template")],
)
def test_dna_strands_transcribe_to_the_same_rna(dna, strand):
    result = translate_sequence(dna, "DNA", strand, 1, 0)
    assert result.rna == "AUGGCUUUUUAA"
    assert result.protein == "MAF*"
    assert [
        (row.codon, row.amino_acid.abbreviation, row.amino_acid.kind) for row in result.codons
    ] == [
        ("AUG", "Met", "start"),
        ("GCU", "Ala", "sense"),
        ("UUU", "Phe", "sense"),
        ("UAA", "Stop", "stop"),
    ]


@pytest.mark.parametrize(
    ("frame", "protein", "tail"),
    [(1, "NA", ""), (2, "M", "CU"), (3, "C", "U")],
)
def test_translation_uses_the_selected_frame(frame, protein, tail):
    result = translate_sequence("AAUGCU", "RNA", "coding", frame, 0)
    # Expected slices include all complete triplets after the skipped prefix.
    assert result.protein == protein
    assert result.trailing_bases == tail


def test_translation_marks_ambiguous_codons_and_does_not_stop_early():
    result = translate_sequence("GCNAANUARAUGGAYRAYU", "RNA", "coding", 1, 0)
    assert result.protein == "AX*MDX"
    assert result.trailing_bases == "U"
    assert result.codons[1].amino_acid.kind == "unknown"
    assert result.codons[2].amino_acid.kind == "stop"


def test_translation_endpoint_pages_have_global_rna_positions(client):
    response = client.post(
        "/api/v1/toolkit/translate",
        json={"sequence": "C" + "AUG" * 101 + "UAA", "frame": 2, "offset": 100},
    )
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["strand"] is None
    assert data["total_codons"] == 102
    assert [(row["position"], row["codon"]) for row in data["codons"]] == [
        (302, "AUG"),
        (305, "UAA"),
    ]


def test_translation_frame_can_have_no_complete_codon():
    result = translate_sequence("AU", "RNA", "coding", 3, 0)
    assert (result.skipped_bases, result.protein, result.trailing_bases, result.codons) == (
        2,
        "",
        "",
        [],
    )


def test_codon_usage_excludes_iupac_triplets_and_includes_stops():
    result = codon_usage("AUGGCNAUGUAANN", "RNA", 1)
    assert (result.valid_codons, result.distinct_codons, result.ambiguous_codons) == (3, 2, 1)
    assert result.trailing_bases == "NN"
    assert len(result.codons) == 64
    aug, uaa, *_ = result.codons
    assert (aug.codon, aug.count, aug.frequency) == ("AUG", 2, pytest.approx(2 / 3))
    assert (uaa.codon, uaa.count, uaa.frequency) == ("UAA", 1, pytest.approx(1 / 3))
    assert uaa.amino_acid.kind == "stop"
    assert sum(row.frequency for row in result.codons) == pytest.approx(1)


@pytest.mark.parametrize(
    ("frame", "observed", "tail"),
    [(1, {"AAT", "GCT"}, ""), (2, {"ATG"}, "CT"), (3, {"TGC"}, "T")],
)
def test_codon_usage_respects_dna_frame_and_alphabet(frame, observed, tail):
    result = codon_usage("AATGCT", "DNA", frame)
    assert result.skipped_bases == frame - 1
    assert {row.codon for row in result.codons if row.count} == observed
    assert result.trailing_bases == tail


def test_codon_usage_reports_an_undefined_frequency_without_valid_codons():
    result = codon_usage("NNNAR", "RNA", 1)
    assert result.ambiguous_codons == 1
    assert result.trailing_bases == "AR"
    assert result.valid_codons == result.distinct_codons == 0
    assert all(row.frequency is None and row.count == 0 for row in result.codons)


def test_codon_usage_api(client):
    response = client.post(
        "/api/v1/toolkit/codon-usage",
        json={"sequence": "C ATG TAG", "frame": 2},
    )
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["valid_codons"] == 2
    assert [(row["codon"], row["frequency"]) for row in data["codons"][:2]] == [
        ("ATG", 0.5),
        ("TAG", 0.5),
    ]


@pytest.mark.parametrize("route", ["translate", "codon-usage"])
def test_framed_endpoints_reject_out_of_range_frame(client, route):
    response = client.post(f"/api/v1/toolkit/{route}", json={"sequence": "ATG", "frame": 4})
    assert response.status_code == 422


@pytest.mark.parametrize("route", ["reverse-complement", "translate", "codon-usage"])
def test_toolkit_accepts_limit_and_rejects_one_more_base(route):
    sequence = "ATG" * 33_333 + "T"
    url = f"/api/v1/toolkit/{route}"
    with TestClient(create_app(Settings(sequence_max_length=100_000))) as test_client:
        accepted = test_client.post(url, json={"sequence": sequence})
        rejected = test_client.post(url, json={"sequence": sequence + "A"})

    assert accepted.status_code == 200
    assert rejected.status_code == 422
    assert rejected.json()["error"]["code"] == "SEQUENCE_TOO_LONG"
    result = accepted.json()["data"]
    if route == "reverse-complement":
        assert result["reverse_complement"] == "A" + "CAT" * 33_333
    elif route == "translate":
        assert result["protein"] == "M" * 33_333
        assert result["trailing_bases"] == "U"
        assert result["total_codons"] == 33_333
        assert len(result["codons"]) == 100
    else:
        assert result["valid_codons"] == 33_333
        assert result["trailing_bases"] == "T"
        assert result["codons"][0]["frequency"] == 1


def test_toolkit_applies_request_size_limit():
    settings = Settings(sequence_max_request_bytes=48)
    with TestClient(create_app(settings)) as test_client:
        result = test_client.post(
            "/api/v1/toolkit/reverse-complement", json={"sequence": "ATG" * 20}
        )

    assert result.status_code == 413
    assert result.json()["error"]["code"] == "HTTP_413"


def test_all_toolkit_endpoints_work_without_model_assets(tmp_path):
    settings = Settings(
        promoter_model_dir=tmp_path / "promoter",
        splice_model_dir=tmp_path / "splice",
        promoter_reference_dir=tmp_path / "reference",
    )
    with TestClient(create_app(settings)) as test_client:
        for path in ("promoters", "splicing"):
            status = test_client.get(f"/api/v1/{path}/status")
            assert status.json()["data"]["model_state"] == "missing_artifacts"
        for route, field, expected in [
            ("reverse-complement", "reverse_complement", "TTACAT"),
            ("translate", "protein", "M*"),
            ("codon-usage", "valid_codons", 2),
        ]:
            response = test_client.post(f"/api/v1/toolkit/{route}", json={"sequence": "ATGTAA"})
            assert response.status_code == 200
            assert response.json()["data"][field] == expected
