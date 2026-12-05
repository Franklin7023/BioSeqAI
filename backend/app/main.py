import logging
from collections.abc import AsyncIterator, Mapping
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from starlette.exceptions import HTTPException
from starlette.middleware.base import RequestResponseEndpoint

from app import __version__
from app.api.health import router
from app.api.promoters import create_promoter_router
from app.api.schemas import ErrorDetail, ErrorResponse
from app.api.sequences import create_sequence_router
from app.api.splicing import create_splice_router
from app.api.toolkit import create_toolkit_router
from app.sequences.analysis import SequenceInputError
from app.settings import WORKSPACE, Settings
from app.web import mount_frontend

logger = logging.getLogger("bioseqai")


def error_response(
    status: int, code: str, message: str, headers: Mapping[str, str] | None = None
) -> JSONResponse:
    error = ErrorResponse(error=ErrorDetail(code=code, message=message))
    return JSONResponse(status_code=status, content=error.model_dump(), headers=headers)


def create_app(settings: Settings | None = None) -> FastAPI:
    config = settings or Settings()

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        logging.basicConfig(
            level=config.log_level,
            format="%(asctime)s %(levelname)s %(name)s %(message)s",
        )
        logger.setLevel(config.log_level)
        logger.info("BioSeqAI %s started", __version__)
        try:
            yield
        finally:
            logger.info("BioSeqAI stopped")

    app = FastAPI(
        title="BioSeqAI API",
        version=__version__,
        lifespan=lifespan,
        responses={
            422: {"model": ErrorResponse, "description": "Request validation failed"},
            500: {"model": ErrorResponse, "description": "Internal server error"},
        },
    )

    @app.middleware("http")
    async def normalize_body_limit_error(
        request: Request, call_next: RequestResponseEndpoint
    ) -> Response:
        response = await call_next(request)
        if response.status_code == 413 and not response.headers.get("content-type", "").startswith(
            "application/json"
        ):
            return error_response(413, "HTTP_413", "Request body is too large")
        return response

    app.add_middleware(
        CORSMiddleware,
        allow_origins=config.cors_origins,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type"],
    )

    @app.exception_handler(HTTPException)
    async def handle_http_error(_request: Request, exc: HTTPException) -> JSONResponse:
        message = exc.detail if isinstance(exc.detail, str) else "Request failed"
        return error_response(exc.status_code, f"HTTP_{exc.status_code}", message, exc.headers)

    @app.exception_handler(RequestValidationError)
    async def handle_invalid_request(
        _request: Request, _exc: RequestValidationError
    ) -> JSONResponse:
        return error_response(422, "VALIDATION_ERROR", "Request validation failed")

    @app.exception_handler(SequenceInputError)
    async def handle_sequence_input(_request: Request, exc: SequenceInputError) -> JSONResponse:
        return error_response(422, exc.code, str(exc))

    @app.exception_handler(Exception)
    async def handle_unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        logger.error("Unhandled error during %s request", request.method, exc_info=exc)
        return error_response(500, "INTERNAL_ERROR", "Internal server error")

    app.include_router(router, prefix="/api/v1")
    app.include_router(create_sequence_router(config), prefix="/api/v1")
    app.include_router(create_promoter_router(config), prefix="/api/v1")
    app.include_router(create_splice_router(config), prefix="/api/v1")
    app.include_router(create_toolkit_router(config), prefix="/api/v1")
    if config.frontend_dist_dir is not None:
        mount_frontend(app, WORKSPACE / config.frontend_dist_dir)
    return app


app = create_app()
