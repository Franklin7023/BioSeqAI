from collections.abc import Iterator
from dataclasses import dataclass
from functools import cache

from Bio.Data.IUPACData import ambiguous_dna_values
from Bio.Seq import reverse_complement, translate

from app.sequences.schemas import Frame, Molecule, OpenReadingFrame, OrfPage

START = "ATG"
STOPS = frozenset(("TAA", "TAG", "TGA"))
PAGE_SIZE = 25


@dataclass(frozen=True, slots=True)
class Candidate:
    start: int
    end: int
    frame: Frame

    @property
    def length(self) -> int:
        return self.end - self.start


@cache
def could_be_stop(codon: str) -> bool:
    choices = [ambiguous_dna_values[base] for base in codon]
    return any(all(base in allowed for base, allowed in zip(stop, choices)) for stop in STOPS)


def candidates(sequence: str, *, reverse: bool = False) -> Iterator[Candidate]:
    length = len(sequence)
    frames: tuple[Frame, Frame, Frame] = (-1, -2, -3) if reverse else (1, 2, 3)
    for offset, frame in enumerate(frames):
        starts: list[int] = []
        for position in range(offset, length - 2, 3):
            codon = sequence[position : position + 3]
            if codon == START:
                starts.append(position)
            elif codon in STOPS:
                end = position + 3
                for start in starts:
                    if reverse:
                        yield Candidate(length - end, length - start, frame)
                    else:
                        yield Candidate(start, end, frame)
                starts.clear()
            elif starts and could_be_stop(codon):
                # A possible stop makes the preceding reading frame incomplete.
                starts.clear()


def find_orfs(sequence: str, molecule: Molecule, offset: int = 0) -> OrfPage:
    forward = sequence.replace("U", "T") if molecule == "RNA" else sequence
    reverse = reverse_complement(forward) if molecule == "DNA" else ""
    hits = list(candidates(forward))
    if reverse:
        hits.extend(candidates(reverse, reverse=True))
    hits.sort(key=lambda hit: (-hit.length, hit.start, hit.frame))

    results = []
    translations: dict[tuple[Frame, int], str] = {}
    for hit in hits[offset : offset + PAGE_SIZE]:
        if hit.frame < 0:
            coding = reverse[len(forward) - hit.end : len(forward) - hit.start]
        else:
            coding = forward[hit.start : hit.end]
        start_codon, stop_codon = coding[:3], coding[-3:]
        if molecule == "RNA":
            start_codon = start_codon.replace("T", "U")
            stop_codon = stop_codon.replace("T", "U")
        # Within a frame, hits sharing a stop are visited longest first.
        # Their translations differ only by the number of leading residues.
        stop = hit.start if hit.frame < 0 else hit.end
        translation_key = (hit.frame, stop)
        if translation_key not in translations:
            translations[translation_key] = translate(coding[:-3], table=1)
        protein_length = hit.length // 3 - 1
        results.append(
            OpenReadingFrame(
                start=hit.start,
                end=hit.end,
                frame=hit.frame,
                strand="-" if hit.frame < 0 else "+",
                length_nt=hit.length,
                start_codon=start_codon,
                stop_codon=stop_codon,
                protein=translations[translation_key][-protein_length:],
            )
        )
    return OrfPage(offset=offset, limit=PAGE_SIZE, total=len(hits), orfs=results)
