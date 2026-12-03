from pathlib import Path
from typing import Literal

from pydantic import PositiveInt
from pydantic_settings import BaseSettings, SettingsConfigDict

WORKSPACE = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="BIOSEQAI_",
        env_file=WORKSPACE / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"] = "INFO"
    cors_origins: tuple[str, ...] = ("http://127.0.0.1:5173", "http://localhost:5173")
    sequence_max_request_bytes: PositiveInt = 2 * 1024 * 1024
    sequence_max_records: PositiveInt = 100
    sequence_max_length: PositiveInt = 100_000
    promoter_model_dir: Path = WORKSPACE / "models" / "gena-promoter-d5f153f"
    promoter_reference_dir: Path = WORKSPACE / "data" / "promoter" / "reference"
    splice_model_dir: Path = WORKSPACE / "models" / "openspliceai-mane-10000"
    frontend_dist_dir: Path | None = None
