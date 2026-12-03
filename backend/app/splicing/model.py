import hashlib
import importlib.metadata
import importlib.util
import logging
from pathlib import Path
from threading import Lock
from typing import Literal, NamedTuple

MODEL_NAME = "OpenSpliceAI · Human MANE 10000 nt"
REVISION = "369ec06283af59447195283a57d0384f4448ad03"
RUNTIME_VERSION = "0.0.7"
FLANK = 5000
MAX_WINDOW = 5000
THRESHOLD = 0.5
CHECKPOINTS = {
    "model_10000nt_rs10.pt": "7b0d6af6239e27392226bbada310ee9e2ce0ced149fb6fdff8996c12cba3cc85",
    "model_10000nt_rs11.pt": "38fe4469eff09ffe5caa291bc224248c81ed68acca0b729afb87450909a8130e",
    "model_10000nt_rs12.pt": "49f38e3fd0e87b81ce22d986d1168eb9b2c55668bfd6aaa064da1082ee668667",
    "model_10000nt_rs13.pt": "bae2756b452f31d45b74604816561da79284d791be37f467491a68342c819b20",
    "model_10000nt_rs14.pt": "cfe2741311ed02dab3042492a5be14029b18d63be693751e9534315a9e4c6271",
}

ModelState = Literal[
    "ready", "configured", "missing_artifacts", "missing_dependencies", "load_failed"
]
SiteKind = Literal["acceptor", "donor"]
logger = logging.getLogger(__name__)


class SpliceModelUnavailable(Exception):
    pass


class WindowSite(NamedTuple):
    offset: int
    kind: SiteKind
    score: float


class SpliceModel:
    def __init__(self, directory: Path):
        self.directory = directory
        self._models = None
        self._load_failed = False
        self._lock = Lock()

    def availability(self) -> ModelState:
        if self._models is not None:
            return "ready"
        if self._load_failed:
            return "load_failed"
        if not all((self.directory / name).is_file() for name in CHECKPOINTS):
            return "missing_artifacts"
        if importlib.util.find_spec("torch") is None:
            return "missing_dependencies"
        try:
            if importlib.metadata.version("openspliceai") != RUNTIME_VERSION:
                return "missing_dependencies"
        except importlib.metadata.PackageNotFoundError:
            return "missing_dependencies"
        return "configured"

    def _load(self):
        import numpy as np
        import torch
        from openspliceai.train_base.openspliceai import SpliceAI

        models = []
        widths = np.asarray([11] * 8 + [21] * 4 + [41] * 4)
        dilations = np.repeat([1, 4, 10, 25], 4)
        for name, expected in CHECKPOINTS.items():
            with (self.directory / name).open("rb") as file:
                if hashlib.file_digest(file, "sha256").hexdigest() != expected:
                    raise ValueError(
                        f"OpenSpliceAI checkpoint failed integrity verification: {name}"
                    )
                file.seek(0)
                state = torch.load(file, weights_only=True, map_location="cpu")
            model = SpliceAI(32, widths, dilations)
            model.load_state_dict(state, strict=True)
            models.append(model.eval())
        return models

    def score_window(self, reference_with_flanks: str) -> list[WindowSite]:
        with self._lock:
            if self.availability() not in {"configured", "ready"}:
                raise SpliceModelUnavailable(
                    "The OpenSpliceAI runtime or checkpoints are unavailable."
                )
            if self._models is None:
                try:
                    self._models = self._load()
                except Exception as exc:
                    self._load_failed = True
                    logger.exception("Could not load the pinned OpenSpliceAI MANE ensemble")
                    raise SpliceModelUnavailable(
                        "The OpenSpliceAI checkpoints could not be loaded."
                    ) from exc
            return _score_models(self._models, reference_with_flanks)


def _score_models(models, reference_with_flanks: str) -> list[WindowSite]:
    import torch

    bases = {base: index for index, base in enumerate("ACGT")}
    encoded = torch.tensor([bases[base] for base in reference_with_flanks])
    inputs = torch.nn.functional.one_hot(encoded, num_classes=4).T.unsqueeze(0).float()
    with torch.inference_mode():
        scores = torch.stack([model(inputs)[0] for model in models]).mean(dim=0)
        if (
            scores.shape != (3, len(reference_with_flanks) - 2 * FLANK)
            or not torch.isfinite(scores).all()
        ):
            raise SpliceModelUnavailable("The OpenSpliceAI ensemble returned invalid predictions.")
        sites = []
        for channel, kind in ((1, "acceptor"), (2, "donor")):
            row = scores[channel]
            sites.extend(
                WindowSite(offset, kind, row[offset].item())
                for offset in torch.where(row >= THRESHOLD)[0].tolist()
            )
    return sorted(sites)
