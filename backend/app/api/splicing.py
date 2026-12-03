from typing import Literal

from fastapi import APIRouter
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from app.api.schemas import ErrorDetail, ErrorResponse, Success
from app.promoters.reference import (
    HumanReference,
    ReferenceIntervalError,
    ReferenceUnavailable,
    Strand,
)
from app.sequences.analysis import SequenceInputError, analyze_record
from app.sequences.schemas import InvalidRecord, Molecule
from app.settings import WORKSPACE, Settings
from app.splicing.model import (
    FLANK,
    MAX_WINDOW,
    MODEL_NAME,
    REVISION,
    THRESHOLD,
    ModelState,
    SiteKind,
    SpliceModel,
    SpliceModelUnavailable,
)


class SpliceInput(BaseModel):
    chromosome: str = Field(pattern=r"^chr(?:[1-9]|1[0-9]|2[0-2]|X|Y)$")
    start: int = Field(ge=0, lt=250_000_000)
    end: int = Field(gt=0, le=250_000_000)
    strand: Strand
    molecule: Molecule = "DNA"
    sequence: str | None = Field(default=None, max_length=10_240)


class SpliceStatus(BaseModel):
    model: str = MODEL_NAME
    revision: str = REVISION
    assembly: Literal["GRCh38"] = "GRCh38"
    flank: int = FLANK
    max_window: int = MAX_WINDOW
    chromosomes: list[str]
    model_state: ModelState


class SpliceSite(BaseModel):
    offset: int
    position: int
    kind: SiteKind
    score: float


class SplicePrediction(BaseModel):
    model: str = MODEL_NAME
    revision: str = REVISION
    assembly: Literal["GRCh38"] = "GRCh38"
    threshold: float = THRESHOLD
    chromosome: str
    start: int
    end: int
    strand: Strand
    molecule: Molecule
    sequence: str
    sites: list[SpliceSite]


def create_splice_router(settings: Settings) -> APIRouter:
    model = SpliceModel(WORKSPACE / settings.splice_model_dir)
    reference = HumanReference(WORKSPACE / settings.promoter_reference_dir)
    router = APIRouter(
        prefix="/splicing",
        tags=["Splice sites"],
        max_body_size=32_768,
        responses={
            413: {"model": ErrorResponse, "description": "Request body too large"},
            503: {"model": ErrorResponse, "description": "Model or reference unavailable"},
        },
    )

    @router.get("/status")
    def get_status() -> Success[SpliceStatus]:
        return Success(
            data=SpliceStatus(
                chromosomes=reference.available_chromosomes(), model_state=model.availability()
            )
        )

    @router.post("/predict", response_model=Success[SplicePrediction])
    def predict(body: SpliceInput) -> Success[SplicePrediction] | JSONResponse:
        if not 1 <= body.end - body.start <= MAX_WINDOW:
            raise SequenceInputError("SPLICE_WINDOW_LENGTH", f"待预测区间须为 1–{MAX_WINDOW} nt。")
        try:
            context = reference.read_interval(
                body.chromosome, body.start - FLANK, body.end + FLANK, body.strand
            )
            if not set(context) <= set("ACGT"):
                raise SequenceInputError("SPLICE_AMBIGUOUS", "参考区间或上下游含有未知碱基。")
            dna = context[FLANK:-FLANK]
            if body.sequence is not None:
                record = analyze_record(1, "GRCh38", body.sequence, body.molecule, MAX_WINDOW)
                if isinstance(record, InvalidRecord):
                    issue = record.issues[0]
                    raise SequenceInputError(issue.code, issue.message)
                if record.sequence.replace("U", "T") != dna:
                    raise SequenceInputError(
                        "SPLICE_REFERENCE_MISMATCH",
                        "输入序列与指定 GRCh38 区间及链向不一致。RNA 输入应保留原生内含子上下文。",
                    )
            sites = model.score_window(context)
        except ReferenceIntervalError as exc:
            raise SequenceInputError(
                "SPLICE_CONTEXT_OUT_OF_RANGE", "所选区间两侧各需 5000 nt 参考序列。"
            ) from exc
        except (ReferenceUnavailable, SpliceModelUnavailable) as exc:
            code = (
                "SPLICE_REFERENCE_UNAVAILABLE"
                if isinstance(exc, ReferenceUnavailable)
                else "SPLICE_MODEL_UNAVAILABLE"
            )
            error = ErrorResponse(error=ErrorDetail(code=code, message=str(exc)))
            return JSONResponse(status_code=503, content=error.model_dump())
        return Success(
            data=SplicePrediction(
                chromosome=body.chromosome,
                start=body.start,
                end=body.end,
                strand=body.strand,
                molecule=body.molecule,
                sequence=dna.replace("T", "U") if body.molecule == "RNA" else dna,
                sites=[
                    SpliceSite(
                        offset=site.offset,
                        position=(
                            body.start + site.offset
                            if body.strand == "+"
                            else body.end - 1 - site.offset
                        ),
                        kind=site.kind,
                        score=site.score,
                    )
                    for site in sites
                ],
            )
        )

    return router
