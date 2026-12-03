import pytest

from app.sequences.analysis import SequenceInputError, analyze_sequences
from app.sequences.schemas import InvalidRecord, ValidRecord


def test_normalizes_dna_and_uses_distinct_statistical_denominators():
    batch = analyze_sequences(" acgtT\r\n nn\tRy ", max_length=20, max_records=5)
    record = batch.records[0]

    assert isinstance(record, ValidRecord)
    assert batch.input_format == "plain"
    assert record.sequence == "ACGTTNNRY"
    assert record.molecule == "DNA"
    stats = record.statistics
    assert (stats.length, stats.canonical_count) == (9, 5)
    assert (stats.unknown_count, stats.other_ambiguity_count) == (2, 2)
    assert stats.gc_fraction == pytest.approx(2 / 5)
    assert stats.at_or_au_fraction == pytest.approx(3 / 5)
    rows = {entry.symbol: entry for entry in stats.composition}
    assert rows["T"].count == 2
    assert rows["N"].fraction == pytest.approx(2 / 9)
    assert sum(row.fraction for row in stats.composition) == pytest.approx(1)


def test_fasta_keeps_insertion_order_and_partial_results():
    text = "\ufeff\r\n>same  description\r\nACT\r\nG\r\n>same  description\r\nACGUU\r\n>bad\r\nAZ-"
    batch = analyze_sequences(text, max_length=20, max_records=3)
    dna, rna, invalid = batch.records

    assert batch.input_format == "fasta"
    assert [record.index for record in batch.records] == [1, 2, 3]
    assert dna.name == rna.name == "same  description"
    assert isinstance(dna, ValidRecord) and dna.molecule == "DNA"
    assert isinstance(rna, ValidRecord) and rna.molecule == "RNA"
    assert rna.statistics.at_or_au_fraction == pytest.approx(3 / 5)
    assert isinstance(invalid, InvalidRecord)
    assert [issue.code for issue in invalid.issues] == ["INVALID_BASES"]
    assert "第 2 位" in invalid.issues[0].message
    assert "第 3 位" in invalid.issues[0].message


@pytest.mark.parametrize("text", ["", " \r\n\t ", "\ufeff"])
def test_empty_input(text):
    with pytest.raises(SequenceInputError) as error:
        analyze_sequences(text, max_length=10, max_records=2)

    assert error.value.code == "EMPTY_INPUT"


@pytest.mark.parametrize(
    ("text", "code"),
    [
        ("ACG\n>second\nGTA", "INVALID_FASTA"),
        (">one\nA\n>two\nC", "TOO_MANY_RECORDS"),
    ],
)
def test_batch_structure_errors(text, code):
    with pytest.raises(SequenceInputError) as error:
        analyze_sequences(text, max_length=10, max_records=1)

    assert error.value.code == code


@pytest.mark.parametrize(
    ("text", "codes"),
    [
        ("> \n", ["EMPTY_HEADER", "EMPTY_SEQUENCE"]),
        (">empty\n \t", ["EMPTY_SEQUENCE"]),
        ("ACGTU", ["MIXED_T_U"]),
        ("ACGTTT", ["SEQUENCE_TOO_LONG"]),
        ("ACＧT", ["INVALID_BASES"]),
        ("ACTX", ["INVALID_BASES"]),
        (" AC \t9T", ["INVALID_BASES"]),
    ],
)
def test_row_errors_return_codes_without_statistics(text, codes):
    record = analyze_sequences(text, max_length=5, max_records=2).records[0]

    assert isinstance(record, InvalidRecord)
    assert [issue.code for issue in record.issues] == codes
    assert "statistics" not in record.model_dump()


def test_unknown_type_can_be_selected_and_preserves_bases():
    auto = analyze_sequences("ACGGN", max_length=10, max_records=2).records[0]
    selected = analyze_sequences(
        "ACGGN", max_length=10, max_records=2, requested_molecule="RNA"
    ).records[0]

    assert isinstance(auto, ValidRecord) and isinstance(selected, ValidRecord)
    assert auto.molecule is None
    assert auto.sequence == selected.sequence
    assert auto.statistics.gc_fraction == selected.statistics.gc_fraction == pytest.approx(0.75)
    assert auto.statistics.at_or_au_fraction is None
    assert selected.molecule == "RNA"
    assert selected.statistics.at_or_au_fraction == pytest.approx(0.25)


def test_explicit_type_must_be_compatible():
    record = analyze_sequences(
        "ACGT", max_length=10, max_records=2, requested_molecule="RNA"
    ).records[0]

    assert isinstance(record, InvalidRecord)
    assert record.issues[0].code == "MOLECULE_CONFLICT"


def test_all_ambiguous_has_no_canonical_denominator():
    record = analyze_sequences(
        "NNRY", max_length=4, max_records=2, requested_molecule="DNA"
    ).records[0]

    assert isinstance(record, ValidRecord)
    stats = record.statistics
    assert stats.length == 4 and stats.canonical_count == 0
    assert (stats.unknown_count, stats.other_ambiguity_count) == (2, 2)
    assert stats.gc_fraction is None and stats.at_or_au_fraction is None
