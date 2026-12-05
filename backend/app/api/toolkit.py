from fastapi import APIRouter
from pydantic import BaseModel, NonNegativeInt

from app.api.schemas import ErrorResponse, Success
from app.sequences.analysis import SequenceInputError, analyze_record
from app.sequences.schemas import InvalidRecord, Molecule
from app.sequences.toolkit import (
    CodonUsageResult,
    ComplementResult,
    ReadingFrame,
    StrandType,
    TranslationResult,
    codon_usage,
    complement_sequence,
    translate_sequence,
)
from app.settings import Settings


class ToolkitInput(BaseModel):
    sequence: str
    molecule: Molecule | None = None


class FramedInput(ToolkitInput):
    frame: ReadingFrame = 1


class TranslationInput(FramedInput):
    strand: StrandType = "coding"
    offset: NonNegativeInt = 0


def validate_sequence(body: ToolkitInput, max_length: int) -> tuple[str, Molecule]:
    record = analyze_record(1, "Toolkit", body.sequence, body.molecule, max_length)
    if isinstance(record, InvalidRecord):
        issue = record.issues[0]
        raise SequenceInputError(issue.code, issue.message)
    if record.molecule is None:
        raise SequenceInputError("MOLECULE_REQUIRED", "序列中没有 T 或 U，请手动选择 DNA 或 RNA。")
    return record.sequence, record.molecule


def create_toolkit_router(settings: Settings) -> APIRouter:
    router = APIRouter(
        prefix="/toolkit",
        tags=["Sequence toolkit"],
        max_body_size=settings.sequence_max_request_bytes,
        responses={413: {"model": ErrorResponse, "description": "Request body too large"}},
    )

    @router.post("/reverse-complement")
    def reverse_complement_sequence(body: ToolkitInput) -> Success[ComplementResult]:
        sequence, molecule = validate_sequence(body, settings.sequence_max_length)
        return Success(data=complement_sequence(sequence, molecule))

    @router.post("/translate")
    def transcribe_and_translate(body: TranslationInput) -> Success[TranslationResult]:
        sequence, molecule = validate_sequence(body, settings.sequence_max_length)
        return Success(
            data=translate_sequence(sequence, molecule, body.strand, body.frame, body.offset)
        )

    @router.post("/codon-usage")
    def count_codons(body: FramedInput) -> Success[CodonUsageResult]:
        sequence, molecule = validate_sequence(body, settings.sequence_max_length)
        return Success(data=codon_usage(sequence, molecule, body.frame))

    return router
