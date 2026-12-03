"""Persistent MAGIv2 worker: one JSON request per line, one JSON reply per line.

Runs in the MAGI environment so the model loads once per analysis run. See
magi_adapter.py for the usage terms (private, noncommercial research only).
"""
from __future__ import annotations
import argparse
from contextlib import redirect_stdout
import json
from pathlib import Path
import sys

import magi_adapter


def dialogue_hint(document):
    """Recognised dialogue in top-to-bottom order; sound effects only when nothing else was read."""
    texts = [item for item in document.get("texts", []) if item.get("text")]
    chosen = [item for item in texts if item.get("is_essential")] or texts
    return " / ".join(item["text"] for item in sorted(chosen, key=lambda item: (item["bbox"][1], item["bbox"][0])))


def handle(line, analyse):
    request_id = None
    try:
        request = json.loads(line)
        request_id = request.get("id")
        analyse(Path(request["image_path"]), Path(request["output_path"]))
        return {"id": request_id, "ok": True}
    except Exception as error:
        return {"id": request_id, "ok": False, "error": "%s: %s" % (type(error).__name__, str(error)[:200]),
                "rejected_page": isinstance(error, ValueError)}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache-dir", type=Path, required=True)
    parser.add_argument("--device", default="cuda")
    args = parser.parse_args(argv)
    sys.dont_write_bytecode = True
    predictor = magi_adapter.magi_predictor(args.cache_dir, args.device)

    # Load before serving: a missing snapshot or GPU must stop the run, not look like a rejected page.
    with redirect_stdout(sys.stderr):
        predictor.load()

    def analyse(page, output):
        with redirect_stdout(sys.stderr):
            magi_adapter.run(page, output, predictor)

    for line in sys.stdin:
        if line.strip():
            print(json.dumps(handle(line, analyse)), flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
