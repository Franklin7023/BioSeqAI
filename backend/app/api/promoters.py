from typing import Literal

from fastapi import APIRouter
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from app.api.schemas import ErrorDetail, ErrorResponse, Success
from app.promoters.model import MODEL_NAME, REVISION, ModelUnavailable, PromoterModel
from app.promoters.reference import WINDOW_SIZE, HumanReference, ReferenceUnavailable, Strand
from app.sequences.analysis import SequenceInputError, analyze_record
from app.sequences.schemas import InvalidRecord
from app.settings import WORKSPACE, Settings

THRESHOLD = 0.5


class PromoterInput(BaseModel):
    chromosome: str = Field(pattern=r"^chr(?:[1-9]|1[0-9]|2[0-2]|X|Y)$")
    start: int = Field(ge=0, le=250_000_000)
    strand: Strand
    sequence: str | None = Field(default=None, max_length=2048)


class PromoterStatus(BaseModel):
    model: str = MODEL_NAME
    revision: str = REVISION
    assembly: Literal["GRCh38"] = "GRCh38"
    window_size: int = WINDOW_SIZE
    chromosomes: list[str]
    model_state: str


class PromoterPrediction(BaseModel):
    model: str = MODEL_NAME
    revision: str = REVISION
    assembly: Literal["GRCh38"] = "GRCh38"
    chromosome: str
    start: int
    end: int
    strand: Strand
    sequence: str
    promoter_probability: float
    threshold: float = THRESHOLD
    classification: Literal["candidate", "below_threshold"]


def create_promoter_router(settings: Settings) -> APIRouter:
    model = PromoterModel(WORKSPACE / settings.promoter_model_dir)
    reference = HumanReference(WORKSPACE / settings.promoter_reference_dir)
    router = APIRouter(
        prefix="/promoters",
        tags=["Promoter classification"],
        max_body_size=8192,
        responses={
            413: {"model": ErrorResponse, "description": "Request body too large"},
            503: {"model": ErrorResponse, "description": "Model or reference unavailable"},
        },
    )

    @router.get("/status")
    def get_status() -> Success[PromoterStatus]:
        return Success(
            data=PromoterStatus(
                chromosomes=reference.available_chromosomes(), model_state=model.availability()
            )
        )

    @router.post("/predict", response_model=Success[PromoterPrediction])
    def predict(body: PromoterInput) -> Success[PromoterPrediction] | JSONResponse:
        try:
            sequence = reference.window(body.chromosome, body.start, body.strand)
            if body.sequence is not None:
                record = analyze_record(1, "GRCh38", body.sequence, "DNA", WINDOW_SIZE)
                if isinstance(record, InvalidRecord):
                    issue = record.issues[0]
                    raise SequenceInputError(issue.code, issue.message)
                if record.sequence != sequence:
                    raise SequenceInputError(
                        "PROMOTER_REFERENCE_MISMATCH",
                        "输入 DNA 与指定坐标和链向的 300 bp GRCh38 参考序列不一致。",
                    )
            score = model.score(sequence)
        except (ReferenceUnavailable, ModelUnavailable) as exc:
            code = (
                "PROMOTER_REFERENCE_UNAVAILABLE"
                if isinstance(exc, ReferenceUnavailable)
                else "PROMOTER_MODEL_UNAVAILABLE"
            )
            error = ErrorResponse(error=ErrorDetail(code=code, message=str(exc)))
            return JSONResponse(status_code=503, content=error.model_dump())
        return Success(
            data=PromoterPrediction(
                chromosome=body.chromosome,
                start=body.start,
                end=body.start + WINDOW_SIZE,
                strand=body.strand,
                sequence=sequence,
                promoter_probability=score,
                classification="candidate" if score >= THRESHOLD else "below_threshold",
            )
        )

    return router
