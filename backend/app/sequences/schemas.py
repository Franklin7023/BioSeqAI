from typing import Annotated, Literal

from pydantic import BaseModel, Field, NonNegativeInt

Molecule = Literal["DNA", "RNA"]
Frame = Literal[-3, -2, -1, 1, 2, 3]


class PasteInput(BaseModel):
    text: str
    molecule: Molecule | None = None


class BaseComposition(BaseModel):
    symbol: str
    count: int
    fraction: float


class SequenceStatistics(BaseModel):
    length: int
    canonical_count: int
    unknown_count: int
    other_ambiguity_count: int
    gc_fraction: float | None
    at_or_au_fraction: float | None
    composition: list[BaseComposition]


class SequenceIssue(BaseModel):
    code: str
    message: str


class RecordIdentity(BaseModel):
    index: int
    name: str


class ValidRecord(RecordIdentity):
    status: Literal["valid"] = "valid"
    molecule: Molecule | None
    sequence: str
    statistics: SequenceStatistics


class InvalidRecord(RecordIdentity):
    status: Literal["invalid"] = "invalid"
    issues: list[SequenceIssue]


SequenceRecord = Annotated[ValidRecord | InvalidRecord, Field(discriminator="status")]


class SequenceBatch(BaseModel):
    input_format: Literal["plain", "fasta"]
    records: list[SequenceRecord]


class OrfInput(BaseModel):
    sequence: str
    molecule: Molecule
    offset: NonNegativeInt = 0


class OpenReadingFrame(BaseModel):
    start: int
    end: int
    length_nt: int
    frame: Frame
    strand: Literal["+", "-"]
    start_codon: str
    stop_codon: str
    protein: str


class OrfPage(BaseModel):
    offset: int
    limit: int
    total: int
    orfs: list[OpenReadingFrame]
