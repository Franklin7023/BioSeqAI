from fastapi import APIRouter

from app import __version__
from app.api.schemas import HealthStatus, Success

router = APIRouter(tags=["Service"])


@router.get("/health")
async def health() -> Success[HealthStatus]:
    return Success(data=HealthStatus(version=__version__))
