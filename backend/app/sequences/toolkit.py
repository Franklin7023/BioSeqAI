from collections import Counter
from typing import Literal

from Bio.Data.CodonTable import unambiguous_rna_by_id
from Bio.Data.IUPACData import protein_letters_1to3
from Bio.Seq import complement, complement_rna, reverse_complement, transcribe, translate
from pydantic import BaseModel

from app.sequences.schemas import Molecule

ReadingFrame = Literal[1, 2, 3]
StrandType = Literal["coding", "template"]
CodonKind = Literal["start", "sense", "stop", "unknown"]
TRANSLATION_PAGE_SIZE = 100
STANDARD_RNA_CODE = unambiguous_rna_by_id[1]
AMINO_ACID_NAMES = {
    "A": "Alanine",
    "C": "Cysteine",
    "D": "Aspartic acid",
    "E": "Glutamic acid",
    "F": "Phenylalanine",
    "G": "Glycine",
    "H": "Histidine",
    "I": "Isoleucine",
    "K": "Lysine",
    "L": "Leucine",
    "M": "Methionine",
    "N": "Asparagine",
    "P": "Proline",
    "Q": "Glutamine",
    "R": "Arginine",
    "S": "Serine",
    "T": "Threonine",
    "V": "Valine",
    "W": "Tryptophan",
    "Y": "Tyrosine",
}


class ComplementResult(BaseModel):
    molecule: Molecule
    original: str
    complement: str
    reverse_complement: str


def complement_sequence(sequence: str, molecule: Molecule) -> ComplementResult:
    paired = complement_rna(sequence) if molecule == "RNA" else complement(sequence)
    return ComplementResult(
        molecule=molecule,
        original=sequence,
        complement=paired,
        reverse_complement=paired[::-1],
    )


class AminoAcid(BaseModel):
    symbol: str
    abbreviation: str
    name: str
    kind: CodonKind


class TranslatedCodon(BaseModel):
    position: int
    codon: str
    amino_acid: AminoAcid


class TranslationResult(BaseModel):
    molecule: Molecule
    original: str
    strand: StrandType | None
    rna: str
    frame: ReadingFrame
    skipped_bases: int
    trailing_bases: str
    protein: str
    total_codons: int
    offset: int
    limit: int = TRANSLATION_PAGE_SIZE
    codons: list[TranslatedCodon]


class CodonCount(BaseModel):
    codon: str
    count: int
    frequency: float | None
    amino_acid: AminoAcid


class CodonUsageResult(BaseModel):
    molecule: Molecule
    frame: ReadingFrame
    skipped_bases: int
    trailing_bases: str
    valid_codons: int
    distinct_codons: int
    ambiguous_codons: int
    codons: list[CodonCount]


def split_frame(sequence: str, frame: ReadingFrame) -> tuple[int, str, str]:
    skipped = min(frame - 1, len(sequence))
    complete_end = len(sequence) - (len(sequence) - skipped) % 3
    return skipped, sequence[skipped:complete_end], sequence[complete_end:]


def describe_codon(codon: str, symbol: str) -> AminoAcid:
    if symbol == "*":
        return AminoAcid(symbol="*", abbreviation="Stop", name="Termination", kind="stop")
    if symbol not in AMINO_ACID_NAMES:
        return AminoAcid(symbol="X", abbreviation="Xaa", name="Undetermined", kind="unknown")
    return AminoAcid(
        symbol=symbol,
        abbreviation=protein_letters_1to3[symbol],
        name=AMINO_ACID_NAMES[symbol],
        kind="start" if codon == "AUG" else "sense",
    )


def translate_sequence(
    sequence: str,
    molecule: Molecule,
    strand: StrandType,
    frame: ReadingFrame,
    offset: int,
) -> TranslationResult:
    if molecule == "DNA":
        coding_dna = reverse_complement(sequence) if strand == "template" else sequence
        rna = transcribe(coding_dna)
    else:
        rna = sequence
    skipped, coding, trailing = split_frame(rna, frame)
    translated = translate(coding, table=1)
    # Biopython can return B, Z or J for a set of possible amino acids.
    protein = "".join(
        symbol if symbol in AMINO_ACID_NAMES or symbol == "*" else "X" for symbol in translated
    )
    page_end = min(offset + TRANSLATION_PAGE_SIZE, len(protein))
    codons = []
    for index in range(offset, page_end):
        start = 3 * index
        codon = coding[start : start + 3]
        codons.append(
            TranslatedCodon(
                position=skipped + start + 1,
                codon=codon,
                amino_acid=describe_codon(codon, protein[index]),
            )
        )
    return TranslationResult(
        molecule=molecule,
        original=sequence,
        strand=strand if molecule == "DNA" else None,
        rna=rna,
        frame=frame,
        skipped_bases=skipped,
        trailing_bases=trailing,
        protein=protein,
        total_codons=len(protein),
        offset=offset,
        codons=codons,
    )


def codon_usage(sequence: str, molecule: Molecule, frame: ReadingFrame) -> CodonUsageResult:
    skipped, coding, trailing = split_frame(sequence, frame)
    rna = transcribe(coding) if molecule == "DNA" else coding
    counts = Counter(rna[i : i + 3] for i in range(0, len(rna), 3))
    symbols = dict(STANDARD_RNA_CODE.forward_table)
    symbols.update(dict.fromkeys(STANDARD_RNA_CODE.stop_codons, "*"))
    valid = sum(counts[codon] for codon in symbols)
    ordered_codons = sorted(symbols, key=lambda codon: (-counts[codon], codon))
    return CodonUsageResult(
        molecule=molecule,
        frame=frame,
        skipped_bases=skipped,
        trailing_bases=trailing,
        valid_codons=valid,
        distinct_codons=sum(counts[codon] > 0 for codon in symbols),
        ambiguous_codons=len(rna) // 3 - valid,
        codons=[
            CodonCount(
                codon=codon.replace("U", "T") if molecule == "DNA" else codon,
                count=counts[codon],
                frequency=counts[codon] / valid if valid else None,
                amino_acid=describe_codon(codon, symbols[codon]),
            )
            for codon in ordered_codons
        ],
    )
