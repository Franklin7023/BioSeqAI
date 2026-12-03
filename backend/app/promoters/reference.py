import gzip
import hashlib
from pathlib import Path
from typing import Literal

from Bio.Seq import reverse_complement

from app.sequences.analysis import SequenceInputError

WINDOW_SIZE = 300
Strand = Literal["+", "-"]

# UCSC hg38 /chromosomes/md5sum.txt, primary nuclear chromosomes.
REFERENCE_MD5 = {
    "chr1": "f069c41e7cc8c2d3a7655cbb2d4186b8",
    "chr2": "609cc41e8a44eb99f87839456c6ed333",
    "chr3": "410294b87e71dbd40cf1b98fbadb443b",
    "chr4": "2a54872d6f884b8a993a7aa16db288df",
    "chr5": "69ee0b7e266a45d1b21fd665f917b009",
    "chr6": "fe629afc52a1a06468b60fde0109e32a",
    "chr7": "9c1df22d2a5ce712a410c65fb6e4aeb6",
    "chr8": "44c1556e73628c8ccbaa62ec39bae86a",
    "chr9": "f7e98217b35f5a7451f1166196b4b33c",
    "chr10": "b7d478cb06a84400f74a8932cd5fad0d",
    "chr11": "76542ddafa00440fb67606649e387d7a",
    "chr12": "ea464740f7571bd35d8bc4776be874fa",
    "chr13": "faddb3ad7e9c468ade70b1c88171f1eb",
    "chr14": "c970b8826b6434daa4292d95a300bfd9",
    "chr15": "fd152c2f9d14aaa1b9267e8a1d7561ff",
    "chr16": "6add68e486a69be4ae8cbbc9453cc173",
    "chr17": "023ccefd298db339159a446e88d742ac",
    "chr18": "f3c68bdafea015e6f724c3d646fa2282",
    "chr19": "5668c1a7edca32cc5d68bbeb26061d81",
    "chr20": "1d42fbb5014b165373aca053f4f24061",
    "chr21": "184df2bd9b812b6e6b6da16c6021369e",
    "chr22": "41b47ce1cc21b558409c19b892e1c0d1",
    "chrX": "58259f5bd35fe7e16aeec4c24ee02206",
    "chrY": "d26954bb71ff5e3b8f794fa4c61bfb15",
}


class ReferenceUnavailable(Exception):
    pass


class ReferenceIntervalError(ValueError):
    pass


class HumanReference:
    def __init__(self, directory: Path):
        self.directory = directory

    def available_chromosomes(self) -> list[str]:
        return [chrom for chrom in REFERENCE_MD5 if self.path(chrom).is_file()]

    def path(self, chromosome: str) -> Path:
        return self.directory / f"{chromosome}.fa.gz"

    def read_interval(self, chromosome: str, start: int, end: int, strand: Strand) -> str:
        expected = REFERENCE_MD5.get(chromosome)
        if expected is None or not 0 <= start < end:
            raise ReferenceIntervalError("Invalid GRCh38 chromosome or interval.")
        try:
            with self.path(chromosome).open("rb") as archive:
                observed = hashlib.file_digest(archive, "md5").hexdigest()
                if observed != expected:
                    raise ReferenceUnavailable(
                        "The GRCh38 chromosome checksum does not match UCSC."
                    )
                archive.seek(0)
                with gzip.GzipFile(fileobj=archive) as fasta:
                    fasta.readline()
                    first_offset = fasta.tell()
                    first_line = fasta.readline()
                    bases_per_line = len(first_line.strip())
                    line, column = divmod(start, bases_per_line)
                    fasta.seek(first_offset + line * len(first_line))
                    length = column + end - start
                    sequence = b"".join(fasta.read(length * 2).splitlines())[column:length]
        except OSError as exc:
            raise ReferenceUnavailable(
                "The GRCh38 chromosome file is missing or unreadable."
            ) from exc
        if len(sequence) != end - start:
            raise ReferenceIntervalError("The interval exceeds the chromosome bounds.")
        decoded = sequence.upper().decode("ascii")
        return reverse_complement(decoded) if strand == "-" else decoded

    def window(self, chromosome: str, start: int, strand: Strand) -> str:
        if chromosome not in REFERENCE_MD5:
            raise SequenceInputError("PROMOTER_CHROMOSOME", "Unsupported GRCh38 chromosome.")
        try:
            sequence = self.read_interval(chromosome, start, start + WINDOW_SIZE, strand)
        except ReferenceIntervalError as exc:
            raise SequenceInputError(
                "PROMOTER_OUT_OF_RANGE", "The 300 bp window exceeds the chromosome bounds."
            ) from exc
        if not set(sequence) <= set("ACGT"):
            raise SequenceInputError(
                "PROMOTER_AMBIGUOUS", "The reference window contains unknown bases."
            )
        return sequence
