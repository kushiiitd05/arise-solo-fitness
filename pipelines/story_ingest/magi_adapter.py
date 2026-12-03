#!/usr/bin/env python3
"""OPTIONAL research adapter: one comic page -> MAGIv2 regions, OCR and links as JSON.

Usage terms: private, personal, noncommercial research only. The MAGIv2 model card
permits "personal, research, non-commercial, and not-for-profit" use; the GitHub
readme (ragavsachdeva/magi) says "academic research purposes only". Neither grants
any right to the comic pages that are analysed.

    CUDA_VISIBLE_DEVICES=<free gpu> python magi_adapter.py PAGE OUTPUT.json --cache-dir DIR

Runs offline. DIR is a Hugging Face cache that already holds the two pinned snapshots
below. The model needs trust_remote_code, so its Python files must match the reviewed
hashes before anything is executed. Outputs are machine proposals that require review.
MAGI was trained on black-and-white English manga: panel/text order follows manga
(right-to-left) conventions and cluster ids are only meaningful within one page.
Split tall webtoon strips into reader-sized pages first.

Snapshots (run once, online, with the same DIR as cache_dir):
    huggingface_hub.snapshot_download("ragavsachdeva/magiv2", revision=REVISION, cache_dir=DIR)
    huggingface_hub.snapshot_download("microsoft/trocr-base-printed", revision=OCR_PROCESSOR_REVISION,
        cache_dir=DIR, allow_patterns=["*.json", "merges.txt"])
Extra packages over torch/transformers: einops, scipy, networkx, matplotlib, timm, shapely, pulp.
"""

from __future__ import annotations

import argparse
from collections.abc import Callable, Mapping, Sequence
from contextlib import redirect_stdout
import hashlib
import io
import json
import math
import os
from pathlib import Path
import sys
import tempfile
import time
from typing import Any

MODEL_ID = "ragavsachdeva/magiv2"
REVISION = "fbc890fec52977142e8ee00bfe26e9458b65517c"
OCR_PROCESSOR_ID = "microsoft/trocr-base-printed"
OCR_PROCESSOR_REVISION = "93450be3f1ed40a930690d951ef3932687cc1892"
# SHA256 of the files read and reviewed at REVISION; they control what code executes.
REVIEWED_CODE_SHA256 = {
    "config.json": "d55b3b0b6c16d61c97c4afd79b0d0e9b2371a4a3442f7dbef2ff838cb089e19f",
    "configuration_magiv2.py": "28e65be99f4287dea300a49ae65ced263054b756113d1f37baf8f1b0fd94e72b",
    "modelling_magiv2.py": "1188ebcb84985fe812e222e51bf0889c586bdbe6f2913f7cbefaf43ffe74e6de",
    "processing_magiv2.py": "2ff8e760e65848ee5d02eaca84ce24381ced97e4cbcf26d2f838d05362a946a8",
    "utils.py": "ea9d9182ee2d02f8dba1cca634dfc3e3528bab50de9e9efa286822ac5ee3195f",
}
SCHEMA_VERSION = 1
MAX_FILE_BYTES = 32 * 1024 * 1024
MAX_PIXELS = 40_000_000
# A 720x1334 reader page behaved; a synthetic 720x5336 strip produced spurious regions.
MAX_RELIABLE_ASPECT = 2.0
REGION_KINDS = ("panels", "texts", "characters", "tails")

Predictor = Callable[[Any], tuple[Mapping[str, Any], Sequence[str], Mapping[str, Any]]]


class AdapterError(ValueError):
    """Invalid input, unreviewed model files or output that breaks the model contract."""


def normalize_box(box: Any, width: int, height: int) -> list[float] | None:
    """Return an ordered xyxy pixel box clipped to the page, or None if it has no area."""
    try:
        values = [float(value) for value in box]
    except (TypeError, ValueError) as error:
        raise AdapterError(f"Malformed box: {box!r}") from error
    if len(values) != 4 or not all(math.isfinite(value) for value in values):
        raise AdapterError(f"Box needs four finite coordinates: {box!r}")
    x1, x2 = (round(min(max(v, 0.0), float(width)), 2) for v in sorted((values[0], values[2])))
    y1, y2 = (round(min(max(v, 0.0), float(height)), 2) for v in sorted((values[1], values[3])))
    if x2 <= x1 or y2 <= y1:
        return None
    return [x1, y1, x2, y2]


def _regions(boxes: Sequence[Any], prefix: str, width: int, height: int) -> tuple[list[dict], dict[int, int]]:
    """Normalise boxes; the mapping goes from model index to surviving position."""
    clipped = [(index, normalize_box(box, width, height)) for index, box in enumerate(boxes)]
    kept = [(index, box) for index, box in clipped if box is not None]
    regions = [{"id": f"{prefix}-{position}", "bbox": box, "order": position} for position, (_, box) in enumerate(kept)]
    return regions, {index: position for position, (index, _) in enumerate(kept)}


def _links(
    pairs: Sequence[Any], texts: tuple[int, dict[int, int]], others: tuple[int, dict[int, int]], other: str
) -> list[dict]:
    links = []
    for pair in pairs:
        if (
            not isinstance(pair, (list, tuple))
            or len(pair) != 2
            or not all(type(value) is int for value in pair)
            or not 0 <= pair[0] < texts[0]
            or not 0 <= pair[1] < others[0]
        ):
            raise AdapterError(f"Invalid text-{other} association: {pair!r}")
        if pair[0] in texts[1] and pair[1] in others[1]:
            links.append({"text_id": f"text-{texts[1][pair[0]]}", f"{other}_id": f"{other}-{others[1][pair[1]]}"})
    return links


def _check_contract(raw: Mapping[str, Any], ocr: Sequence[str]) -> None:
    required = (*REGION_KINDS, "text_character_associations", "text_tail_associations",
                "character_cluster_labels", "is_essential_text")
    missing = [key for key in required if key not in raw]
    if missing:
        raise AdapterError(f"Model output is missing: {', '.join(missing)}")
    if len(ocr) != len(raw["texts"]) or not all(isinstance(text, str) for text in ocr):
        raise AdapterError("OCR must return one string per text box")
    if len(raw["is_essential_text"]) != len(raw["texts"]):
        raise AdapterError("Essential-text flags do not match text boxes")
    if len(raw["character_cluster_labels"]) != len(raw["characters"]):
        raise AdapterError("Cluster labels do not match character boxes")


def normalize_prediction(raw: Mapping[str, Any], ocr: Sequence[str], width: int, height: int) -> dict:
    """Turn one MAGIv2 page result into id-referenced records without mutating it."""
    _check_contract(raw, ocr)
    built = {kind: _regions(raw[kind], kind[:-1], width, height) for kind in REGION_KINDS}
    counted = {kind: (len(raw[kind]), built[kind][1]) for kind in REGION_KINDS}

    texts = [
        {**built["texts"][0][position], "text": ocr[index].strip(), "is_essential": bool(raw["is_essential_text"][index])}
        for index, position in built["texts"][1].items()
    ]
    cluster_names: dict[Any, str] = {}
    characters = []
    for index, position in built["characters"][1].items():
        label = raw["character_cluster_labels"][index]
        name = cluster_names.setdefault(label, f"cluster-{len(cluster_names)}")
        characters.append({**built["characters"][0][position], "cluster_id": name})
    clusters = [
        {"id": name, "character_ids": [c["id"] for c in characters if c["cluster_id"] == name]}
        for name in cluster_names.values()
    ]
    return {
        "panels": built["panels"][0],
        "texts": texts,
        "characters": characters,
        "tails": built["tails"][0],
        "character_clusters": clusters,
        "speaker_links": _links(raw["text_character_associations"], counted["texts"], counted["characters"], "character"),
        "tail_links": _links(raw["text_tail_associations"], counted["texts"], counted["tails"], "tail"),
        "dropped_regions": {kind: len(raw[kind]) - len(built[kind][0]) for kind in REGION_KINDS},
    }


def load_page(page: Path) -> tuple[Any, dict]:
    """Decode a page to the grayscale RGB array used by the official MAGIv2 example."""
    try:
        if page.stat().st_size > MAX_FILE_BYTES:
            raise AdapterError(f"Page file exceeds {MAX_FILE_BYTES} bytes")
        data = page.read_bytes()
    except OSError as error:
        raise AdapterError(f"Cannot read page: {error}") from error

    import numpy as np
    from PIL import Image

    try:
        with Image.open(io.BytesIO(data)) as image:
            width, height = image.size
            if width * height > MAX_PIXELS:
                raise AdapterError(f"Page exceeds {MAX_PIXELS} pixels")
            pixels = np.array(image.convert("L").convert("RGB"))
    except (OSError, SyntaxError, Image.DecompressionBombError) as error:
        raise AdapterError(f"Cannot decode page image: {error}") from error
    source = {"file": page.name, "sha256": hashlib.sha256(data).hexdigest(), "width": width, "height": height}
    return pixels, source


def atomic_write_json(output: Path, document: Mapping[str, Any]) -> None:
    payload = json.dumps(document, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w", encoding="utf-8", prefix=f".{output.name}.", suffix=".tmp", dir=output.parent, delete=False
        ) as handle:
            temporary = Path(handle.name)
            handle.write(payload)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, output)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def run(page: Path, output: Path, predictor: Predictor) -> dict:
    """Analyse one page. Nothing is written unless every step succeeds."""
    if output.resolve() == page.resolve():
        raise AdapterError("Output path must differ from the page path")
    pixels, source = load_page(page)
    raw, ocr, runtime = predictor(pixels)
    document = {
        "schema_version": SCHEMA_VERSION,
        "model": {
            "id": MODEL_ID,
            "revision": REVISION,
            "ocr_processor_id": OCR_PROCESSOR_ID,
            "ocr_processor_revision": OCR_PROCESSOR_REVISION,
        },
        "usage_restriction": "private noncommercial research only",
        "review_required": True,
        "source": source,
        "warnings": ["tall_page_detection_unreliable"] if source["height"] > MAX_RELIABLE_ASPECT * source["width"] else [],
        "preprocessing": "grayscale_rgb",
        "bbox_format": "xyxy_pixels",
        "reading_order": "magi_manga_convention_unverified",
        "cluster_scope": "single_page",
        **normalize_prediction(raw, ocr, source["width"], source["height"]),
        "runtime": dict(runtime),
    }
    atomic_write_json(output, document)
    return document


def offline_environment(cache_dir: Path) -> dict[str, str]:
    """Keep every library cache inside cache_dir and forbid Hub network access."""
    root = Path(cache_dir)
    return {
        "HF_HUB_OFFLINE": "1",
        "TRANSFORMERS_OFFLINE": "1",
        "HF_HUB_DISABLE_TELEMETRY": "1",
        "PYTHONDONTWRITEBYTECODE": "1",
        "MPLBACKEND": "Agg",
        "HF_HOME": str(root / "hf-home"),
        "HF_HUB_CACHE": str(root),
        "HF_MODULES_CACHE": str(root / "hf-home" / "modules"),
        "MPLCONFIGDIR": str(root / "matplotlib"),
        "XDG_CACHE_HOME": str(root / "xdg"),
        "TORCH_HOME": str(root / "torch"),
    }


def snapshot_path(cache_dir: Path, model_id: str, revision: str) -> Path:
    path = Path(cache_dir) / f"models--{model_id.replace('/', '--')}" / "snapshots" / revision
    if not path.is_dir():
        raise AdapterError(f"Pinned snapshot is not downloaded: {model_id}@{revision}")
    return path


def verify_remote_code(snapshot: Path, reviewed: Mapping[str, str] = REVIEWED_CODE_SHA256) -> None:
    unexpected = sorted(path.name for path in snapshot.rglob("*.py") if path.relative_to(snapshot).as_posix() not in reviewed)
    if unexpected:
        raise AdapterError(f"Unreviewed Python files in snapshot: {', '.join(unexpected)}")
    for name, expected in reviewed.items():
        path = snapshot / name
        if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest() != expected:
            raise AdapterError(f"Model file is missing or differs from the reviewed revision: {name}")


def _load_model(cache_dir: Path, device: str) -> Any:
    snapshot = snapshot_path(cache_dir, MODEL_ID, REVISION)
    processor = snapshot_path(cache_dir, OCR_PROCESSOR_ID, OCR_PROCESSOR_REVISION)
    verify_remote_code(snapshot)
    os.environ.update(offline_environment(cache_dir))
    sys.dont_write_bytecode = True

    import torch
    from transformers import AutoConfig, AutoModel

    if device.startswith("cuda") and not torch.cuda.is_available():
        raise AdapterError("CUDA is not available; select a free GPU with CUDA_VISIBLE_DEVICES")
    config = AutoConfig.from_pretrained(str(snapshot), trust_remote_code=True, local_files_only=True)
    # Pin the OCR processor to a local snapshot and stop timm fetching backbone weights
    # that the MAGIv2 checkpoint replaces anyway.
    config.ocr_pretrained_processor_path = str(processor)
    config.detection_model_config.use_pretrained_backbone = False
    model, info = AutoModel.from_pretrained(
        str(snapshot), config=config, trust_remote_code=True, local_files_only=True, output_loading_info=True
    )
    # A library version drift must not silently leave randomly initialised weights.
    if info["missing_keys"] or info["mismatched_keys"]:
        raise AdapterError(
            f"Checkpoint did not load completely: {len(info['missing_keys'])} missing "
            f"(first: {info['missing_keys'][:3]}), {len(info['mismatched_keys'])} mismatched"
        )
    return model.to(device).eval()


def magi_predictor(cache_dir: Path, device: str = "cuda") -> Predictor:
    """Build a predictor that loads MAGIv2 on first use and reuses it afterwards."""
    state: dict[str, Any] = {}

    def load() -> Any:
        if "model" not in state:
            state["model"] = _load_model(Path(cache_dir).resolve(), device)
        return state["model"]

    def predict(pixels: Any) -> tuple[Mapping[str, Any], Sequence[str], Mapping[str, Any]]:
        started = time.perf_counter()
        model = load()

        import torch
        import transformers

        cuda = device.startswith("cuda")
        if cuda:
            torch.cuda.synchronize()
        loaded = time.perf_counter()
        with torch.no_grad():
            raw = model.predict_detections_and_associations([pixels])[0]
            ocr = model.predict_ocr([pixels], [raw["texts"]])[0]
        if cuda:
            torch.cuda.synchronize()
        runtime = {
            "device": torch.cuda.get_device_name(device) if cuda else device,
            "torch": torch.__version__,
            "transformers": transformers.__version__,
            "load_seconds": round(loaded - started, 3),
            "inference_seconds": round(time.perf_counter() - loaded, 3),
            "peak_vram_allocated_mib": round(torch.cuda.max_memory_allocated(device) / 2**20) if cuda else None,
            "peak_vram_reserved_mib": round(torch.cuda.max_memory_reserved(device) / 2**20) if cuda else None,
        }
        return raw, ocr, runtime

    predict.load = load
    return predict


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("page", type=Path, help="page image file (any format Pillow can decode)")
    parser.add_argument("output", type=Path, help="JSON file to write atomically")
    parser.add_argument("--cache-dir", type=Path, required=True, help="Hugging Face cache with the pinned snapshots")
    parser.add_argument("--device", default="cuda", help="torch device (default: cuda)")
    args = parser.parse_args(argv)
    # The runtime reuses another environment's packages; never write bytecode into it.
    sys.dont_write_bytecode = True
    try:
        # Library chatter must not mix with the summary line on stdout.
        with redirect_stdout(sys.stderr):
            document = run(args.page, args.output, magi_predictor(args.cache_dir, args.device))
    except AdapterError as error:
        print(f"magi_adapter: {error}", file=sys.stderr)
        return 2
    counts = {kind: len(document[kind]) for kind in (*REGION_KINDS, "character_clusters", "speaker_links")}
    print(json.dumps({"output": str(args.output), "counts": counts, "runtime": document["runtime"]}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
