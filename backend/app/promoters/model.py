import hashlib
import importlib.util
import json
import logging
import math
from pathlib import Path
from threading import Lock

REVISION = "d5f153fd90c994d45f14463bff5c335031967dab"
MODEL_NAME = "GENA-LM · promoters_300_run_1"
ARTIFACTS = {
    "config.json": "3d379b64bacfb7ef0f95fb752b00559c23021380",
    "modeling_bert.py": "a6a0840894d01d79083ff642e220316a77b1d1af",
    "tokenizer.json": "6bc2385d018b88abf02fce665a1fe0165a74c5b5",
    "pytorch_model.bin": "8ea29f842af2700378f61738476188f19a014820452c243bf0f8452c34791977",
}
DEPENDENCIES = ("torch", "transformers", "tokenizers")
logger = logging.getLogger(__name__)


class ModelUnavailable(Exception):
    pass


def artifact_digest(name: str, path: Path) -> str:
    with path.open("rb") as file:
        if name == "pytorch_model.bin":
            return hashlib.file_digest(file, "sha256").hexdigest()
        content = file.read()
    return hashlib.sha1(f"blob {len(content)}\0".encode() + content).hexdigest()


class PromoterModel:
    def __init__(self, directory: Path):
        self.directory = directory
        self._model = None
        self._load_failed = False
        self._lock = Lock()

    def availability(self) -> str:
        if self._model is not None:
            return "ready"
        if self._load_failed:
            return "load_failed"
        if not all((self.directory / name).is_file() for name in ARTIFACTS):
            return "missing_artifacts"
        if any(importlib.util.find_spec(name) is None for name in DEPENDENCIES):
            return "missing_dependencies"
        return "configured"

    def _load(self):
        import torch
        from tokenizers import Tokenizer
        from transformers import BertConfig

        for name, expected in ARTIFACTS.items():
            if artifact_digest(name, self.directory / name) != expected:
                raise ValueError(f"Checkpoint artifact failed integrity verification: {name}")
        # Execute the audited revision locally, with its checksum checked above.
        spec = importlib.util.spec_from_file_location(
            "bioseqai_gena_bert", self.directory / "modeling_bert.py"
        )
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        config = BertConfig.from_dict(
            json.loads((self.directory / "config.json").read_text(encoding="utf-8"))
        )
        model = module.BertForSequenceClassification(config)
        state = torch.load(
            self.directory / "pytorch_model.bin", map_location="cpu", weights_only=True
        )
        model.load_state_dict(state, strict=True)
        tokenizer = Tokenizer.from_file(str(self.directory / "tokenizer.json"))
        return model.eval(), tokenizer

    def score(self, sequence: str) -> float:
        with self._lock:
            if self.availability() not in {"configured", "ready"}:
                raise ModelUnavailable("Promoter model unavailable.")
            if self._model is None:
                try:
                    self._model = self._load()
                except Exception as exc:
                    self._load_failed = True
                    logger.exception("Could not load the pinned GENA-LM checkpoint")
                    raise ModelUnavailable("Promoter checkpoint could not be loaded.") from exc

        import torch

        model, tokenizer = self._model
        encoded = tokenizer.encode(sequence, add_special_tokens=False)
        # Reproduce the author's fixed 128-token representation.
        ids = [tokenizer.token_to_id("[CLS]"), *encoded.ids[:126], tokenizer.token_to_id("[SEP]")]
        padding = 128 - len(ids)
        attention = [1] * len(ids) + [0] * padding
        ids += [tokenizer.token_to_id("[PAD]")] * padding
        with torch.inference_mode():
            output = model(input_ids=torch.tensor([ids]), attention_mask=torch.tensor([attention]))
            score = output.logits.softmax(dim=-1)[0, 1].item()
        if not math.isfinite(score):
            raise ModelUnavailable("Promoter checkpoint did not return a finite score.")
        return score
