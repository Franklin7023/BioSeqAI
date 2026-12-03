import pytest
from Bio.Seq import reverse_complement
from fastapi.testclient import TestClient

from app.main import create_app
from app.sequences.orf import PAGE_SIZE, find_orfs
from app.settings import Settings

ORF_URL = "/api/v1/sequences/orfs"


@pytest.mark.parametrize(("padding", "frame"), [(0, 1), (1, 2), (2, 3)])
def test_dna_forward_frames(padding, frame):
    result = find_orfs("C" * padding + "ATGGCATAA" + "CC", "DNA")
    assert result.total == 1
    hit = result.orfs[0]
    assert (hit.start, hit.end, hit.frame, hit.strand) == (padding, padding + 9, frame, "+")
    assert (hit.length_nt, hit.start_codon, hit.stop_codon, hit.protein) == (9, "ATG", "TAA", "MA")


@pytest.mark.parametrize(("padding", "frame"), [(0, -1), (1, -2), (2, -3)])
def test_reverse_frames_map_to_original_coordinates(padding, frame):
    seq = "GGTTATGCCAT" + "C" * padding
    result = find_orfs(seq, "DNA")
    assert result.total == 1
    hit = result.orfs[0]
    assert (hit.start, hit.end, hit.frame, hit.strand) == (2, 11, frame, "-")
    assert seq[hit.start : hit.end] == "TTATGCCAT"
    assert (hit.length_nt, hit.start_codon, hit.stop_codon, hit.protein) == (9, "ATG", "TAA", "MA")


@pytest.mark.parametrize("stop", ["UAA", "UAG", "UGA"])
def test_rna_keeps_u_in_codon_output(stop):
    result = find_orfs("CAUGGCU" + stop, "RNA")
    hit = result.orfs[0]
    assert (hit.frame, hit.start, hit.end) == (2, 1, 10)
    assert (hit.start_codon, hit.stop_codon, hit.protein) == ("AUG", stop, "MA")


def test_rna_does_not_scan_reverse_complement():
    assert find_orfs("GGUUAUGCCAUCC", "RNA").total == 0


def test_nested_start_sites_share_first_in_frame_stop_and_sort_by_length():
    result = find_orfs("ATGATGAAATAATTTATGTGA", "DNA")
    assert [(orf.start, orf.end, orf.protein, orf.stop_codon) for orf in result.orfs] == [
        (0, 12, "MMK", "TAA"),
        (3, 12, "MK", "TAA"),
        (15, 21, "M", "TGA"),
    ]


def test_nested_translations_after_a_page_boundary_on_the_reverse_strand():
    sequence = reverse_complement("ATG" * 45 + "GCNTAA")
    page = find_orfs(sequence, "DNA", PAGE_SIZE)
    reverse_hits = [hit for hit in page.orfs if hit.frame == -1]
    assert len(reverse_hits) == 20
    for hit in reverse_hits:
        assert hit.protein == "M" * (hit.length_nt // 3 - 2) + "A"


@pytest.mark.parametrize("sequence", ["ATGAA", "ATGNNNTAA", "ATGTARTAA", "ATNAAATAG"])
def test_incomplete_or_uncertain_orfs_are_excluded(sequence):
    assert find_orfs(sequence, "DNA").total == 0


def test_unambiguous_translation_and_unknown_residue_from_iupac():
    hit = find_orfs("ATGGCNAANTAA", "DNA").orfs[0]
    assert hit.protein == "MAX"


def test_pages_have_consistent_count_and_stable_order():
    sequence = "ATGTAACCC" * (PAGE_SIZE + 5)
    first = find_orfs(sequence, "DNA")
    second = find_orfs(sequence, "DNA", PAGE_SIZE)
    assert first.total == second.total == PAGE_SIZE + 5
    assert [hit.start for hit in first.orfs + second.orfs] == list(range(0, len(sequence), 9))
    assert find_orfs(sequence, "DNA", len(sequence)).orfs == []


def test_orf_endpoint_validates_and_returns_reverse_frame():
    with TestClient(create_app(Settings(log_level="WARNING"))) as client:
        response = client.post(ORF_URL, json={"sequence": " ggttatgccatcc\n", "molecule": "DNA"})
    assert response.status_code == 200
    page = response.json()["data"]
    assert page["offset"] == 0 and page["total"] == 1
    assert page["orfs"] == [
        {
            "start": 2,
            "end": 11,
            "length_nt": 9,
            "frame": -3,
            "strand": "-",
            "start_codon": "ATG",
            "stop_codon": "TAA",
            "protein": "MA",
        },
    ]


@pytest.mark.parametrize(
    ("parameters", "code"),
    [
        ({"sequence": "AUGUAA", "molecule": "DNA"}, "MOLECULE_CONFLICT"),
        ({"sequence": "ATZ", "molecule": "DNA"}, "INVALID_BASES"),
        ({"sequence": "", "molecule": "DNA"}, "EMPTY_SEQUENCE"),
        ({"sequence": "ATGTAA", "molecule": "DNA", "offset": -1}, "VALIDATION_ERROR"),
        ({"sequence": "ACG"}, "VALIDATION_ERROR"),
    ],
)
def test_orf_endpoint_rejects_invalid_inputs(parameters, code):
    with TestClient(create_app(Settings(log_level="WARNING"))) as client:
        response = client.post(ORF_URL, json=parameters)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == code
