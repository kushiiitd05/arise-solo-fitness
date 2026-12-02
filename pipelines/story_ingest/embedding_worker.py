#!/usr/bin/env python3
"""Persistent SigLIP2 image encoder; one JSON request/response per line.

Model weights load on the first valid image request. Dependency/model diagnostics
go to stderr; stdout contains only protocol responses. Paths are local to the
worker. The caller controls dependency installation and model-cache provisioning.
"""

from __future__ import annotations

import argparse
from collections.abc import Mapping
from contextlib import redirect_stdout
import json
import math
import os
from pathlib import Path
import sys
import tempfile


class RequestError(ValueError):
    """A validation error whose fixed message is safe to send to the caller."""


def image_feature_tensor(output):
    """Handle Transformers 4 tensors and newer pooled ModelOutput/tuples.

    Token-level hidden states are deliberately never flattened or averaged.
    """
    if getattr(output, "ndim", None) is not None:
        return output
    for name in ("image_embeds", "pooler_output"):
        value = output.get(name) if isinstance(output, Mapping) else getattr(output, name, None)
        if value is not None:
            return value
    if isinstance(output, (tuple, list)):
        for value in output:
            if getattr(value, "ndim", None) in (1, 2):
                return value
    raise ValueError("Model returned no pooled image features")


def normalized_vector(output):
    """Return one finite, contiguous, L2-normalized float32 feature vector."""
    import numpy as np

    features = image_feature_tensor(output)
    if hasattr(features, "detach"):
        features = features.detach().float().cpu().numpy()
    vector = np.asarray(features, dtype=np.float32)
    if vector.ndim == 2 and vector.shape[0] == 1:
        vector = vector[0]
    if vector.ndim != 1 or vector.size == 0:
        raise ValueError("Expected exactly one pooled image feature vector")
    if not np.isfinite(vector).all():
        raise ValueError("Image features contain non-finite values")
    # Float64 accumulation prevents overflow for otherwise finite float32 input.
    norm = float(np.linalg.norm(vector.astype(np.float64)))
    if not math.isfinite(norm) or norm <= 0:
        raise ValueError("Image features have no finite positive norm")
    return np.ascontiguousarray(vector.astype(np.float64) / norm, dtype=np.float32)


def atomic_save_vector(output_path: Path, vector) -> None:
    import numpy as np

    output_path.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="wb", prefix=f".{output_path.name}.", suffix=".tmp", dir=output_path.parent, delete=False
        ) as handle:
            temporary = Path(handle.name)
            np.save(handle, vector, allow_pickle=False)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, output_path)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


class EmbeddingWorker:
    def __init__(
        self, model: str, cache_dir: str | None, threads: int, device: str,
        revision: str | None = None,
    ):
        self.model_name = model
        self.cache_dir = cache_dir
        self.threads = threads
        self.device = device
        self.requested_revision = revision
        self.model = None
        self.processor = None
        self.torch = None
        self.revision = None

    def load(self) -> None:
        if self.model is not None:
            return
        import torch
        from transformers import AutoModel, AutoProcessor

        torch.set_num_threads(self.threads)
        model = AutoModel.from_pretrained(
            self.model_name, cache_dir=self.cache_dir, trust_remote_code=False,
            revision=self.requested_revision,
        )
        revision = getattr(model.config, "_commit_hash", None)
        # Local snapshot directories can also identify their immutable revision.
        if not revision:
            parts = Path(self.model_name).expanduser().resolve().parts
            if "snapshots" in parts:
                index = parts.index("snapshots") + 1
                if index < len(parts):
                    revision = parts[index]
        processor_options = {"cache_dir": self.cache_dir, "trust_remote_code": False}
        if revision or self.requested_revision:
            processor_options["revision"] = revision or self.requested_revision
        processor = AutoProcessor.from_pretrained(self.model_name, **processor_options)
        model.to(torch.device(self.device))
        model.eval()
        self.model = model
        self.processor = processor
        self.torch = torch
        self.revision = revision

    def embed(self, request: dict) -> dict:
        from PIL import Image, ImageOps

        for field in ("image_path", "output_path"):
            if not isinstance(request.get(field), str) or not request[field].strip():
                raise RequestError(f"{field} must be a nonempty local path")
        image_path = Path(request["image_path"]).expanduser()
        output_path = Path(request["output_path"]).expanduser()
        if not image_path.is_file():
            raise RequestError("image_path must reference an existing local file")
        if image_path.resolve() == output_path.resolve():
            raise RequestError("output_path must differ from image_path")
        # Decode before loading weights, so bad input does not trigger a download.
        with Image.open(image_path) as source:
            image = ImageOps.exif_transpose(source).convert("RGB")
        try:
            self.load()
            inputs = self.processor(images=image, return_tensors="pt")
            inputs = {
                key: value.to(self.device) if hasattr(value, "to") else value
                for key, value in inputs.items()
            }
            with self.torch.inference_mode():
                vector = normalized_vector(self.model.get_image_features(**inputs))
            atomic_save_vector(output_path, vector)
        finally:
            image.close()
        return {
            "id": request.get("id"),
            "ok": True,
            "dimension": int(vector.size),
            "model": self.model_name,
            "revision": self.revision,
            "output_path": str(output_path),
        }


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", default="google/siglip2-base-patch16-224")
    parser.add_argument("--revision", help="Model commit, tag or branch to resolve")
    parser.add_argument("--cache-dir")
    parser.add_argument("--threads", type=int, default=4)
    parser.add_argument("--device", default="cpu")
    args = parser.parse_args(argv)
    if args.threads < 1:
        parser.error("--threads must be positive")
    worker = EmbeddingWorker(
        args.model, args.cache_dir, args.threads, args.device, revision=args.revision
    )
    for line in sys.stdin:
        if not line.strip():
            continue
        request_id = None
        try:
            try:
                request = json.loads(line)
            except (ValueError, RecursionError):
                raise RequestError("Invalid JSON request") from None
            if not isinstance(request, dict):
                raise RequestError("Request must be a JSON object")
            candidate_id = request.get("id")
            if candidate_id is not None and not isinstance(candidate_id, (str, int, float)):
                raise RequestError("id must be a JSON scalar")
            if isinstance(candidate_id, float) and not math.isfinite(candidate_id):
                raise RequestError("id must be finite")
            request_id = candidate_id
            if request.get("op") == "shutdown":
                print(json.dumps({"id": request_id, "ok": True, "op": "shutdown"}), flush=True)
                return 0
            if request.get("op") not in (None, "embed"):
                raise RequestError("Unsupported operation")
            with redirect_stdout(sys.stderr):
                response = worker.embed(request)
        except Exception as error:
            # Upstream exceptions can include URLs, headers, prompts or paths.
            message = str(error) if isinstance(error, RequestError) else f"Embedding failed ({type(error).__name__})"
            response = {"id": request_id, "ok": False, "error": message}
        print(json.dumps(response, ensure_ascii=True, allow_nan=False), flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
