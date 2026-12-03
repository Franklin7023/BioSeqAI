from typing import Annotated

from fastapi import APIRouter, File, UploadFile

from app.api.schemas import ErrorResponse, Success
from app.sequences.analysis import SequenceInputError, analyze_record, analyze_sequences
from app.sequences.orf import find_orfs
from app.sequences.schemas import InvalidRecord, OrfInput, OrfPage, PasteInput, SequenceBatch
from app.settings import Settings


def create_sequence_router(settings: Settings) -> APIRouter:
    router = APIRouter(
        prefix="/sequences",
        tags=["Sequence analysis"],
        max_body_size=settings.sequence_max_request_bytes,
        responses={413: {"model": ErrorResponse, "description": "Request body too large"}},
    )

    @router.post("/analyze")
    def analyze_paste(body: PasteInput) -> Success[SequenceBatch]:
        batch = analyze_sequences(
            body.text,
            max_length=settings.sequence_max_length,
            max_records=settings.sequence_max_records,
            requested_molecule=body.molecule,
        )
        return Success(data=batch)

    @router.post("/analyze-fasta")
    def analyze_file(file: Annotated[UploadFile, File()]) -> Success[SequenceBatch]:
        try:
            text = file.file.read().decode("utf-8")
        except UnicodeDecodeError as exc:
            raise SequenceInputError(
                "INVALID_ENCODING", "请上传 UTF-8 或 ASCII 编码的 FASTA。"
            ) from exc
        batch = analyze_sequences(
            text,
            max_length=settings.sequence_max_length,
            max_records=settings.sequence_max_records,
            require_fasta=True,
        )
        return Success(data=batch)

    @router.post("/orfs", tags=["ORF"])
    def analyze_orfs(body: OrfInput) -> Success[OrfPage]:
        record = analyze_record(
            1, "ORF", body.sequence, body.molecule, settings.sequence_max_length
        )
        if isinstance(record, InvalidRecord):
            issue = record.issues[0]
            raise SequenceInputError(issue.code, issue.message)
        return Success(data=find_orfs(record.sequence, body.molecule, body.offset))

    return router
