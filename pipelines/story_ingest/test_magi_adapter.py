"""Offline MAGI adapter checks; no Torch, Transformers, model files or network."""

from __future__ import annotations

from copy import deepcopy
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

import magi_adapter
from magi_adapter import (
    AdapterError,
    atomic_write_json,
    normalize_box,
    normalize_prediction,
    offline_environment,
    run,
    verify_remote_code,
)


def raw_prediction() -> dict:
    return {
        "panels": [[0, 0, 100, 90], [0, 100, 100, 200]],
        "texts": [[10, 10, 40, 30], [50, 110, 90, 130]],
        "characters": [[5, 40, 45, 88], [50, 140, 95, 199], [1, 1, 20, 20]],
        "tails": [[20, 30, 25, 38]],
        "text_character_associations": [[0, 1], [1, 2]],
        "text_tail_associations": [[0, 0]],
        "character_cluster_labels": [0, 1, 0],
        "is_essential_text": [True, False],
    }


class BoxTests(unittest.TestCase):
    def test_box_is_ordered_clipped_and_rounded(self):
        self.assertEqual(normalize_box([120.0, -4.0, 10.1234, 50.0], 100, 200), [10.12, 0.0, 100.0, 50.0])

    def test_box_with_no_area_inside_the_page_is_rejected_as_none(self):
        self.assertIsNone(normalize_box([150, 10, 180, 20], 100, 200))
        self.assertIsNone(normalize_box([10, 10, 10, 20], 100, 200))

    def test_malformed_or_non_finite_box_raises(self):
        for box in ([1, 2, 3], [1, 2, 3, float("nan")], [1, 2, float("inf"), 4], ["a", 2, 3, 4], None):
            with self.subTest(box=box), self.assertRaises(AdapterError):
                normalize_box(box, 100, 200)


class NormalizationTests(unittest.TestCase):
    def normalize(self, raw, ocr):
        return normalize_prediction(raw, ocr, 100, 200)

    def test_regions_clusters_and_links_use_stable_ids(self):
        result = self.normalize(raw_prediction(), ["  HELLO ", "BYE"])
        self.assertEqual([p["id"] for p in result["panels"]], ["panel-0", "panel-1"])
        self.assertEqual(result["texts"][0], {
            "id": "text-0", "bbox": [10.0, 10.0, 40.0, 30.0], "order": 0, "text": "HELLO", "is_essential": True,
        })
        self.assertEqual([c["cluster_id"] for c in result["characters"]], ["cluster-0", "cluster-1", "cluster-0"])
        self.assertEqual(result["character_clusters"], [
            {"id": "cluster-0", "character_ids": ["character-0", "character-2"]},
            {"id": "cluster-1", "character_ids": ["character-1"]},
        ])
        self.assertEqual(result["speaker_links"], [
            {"text_id": "text-0", "character_id": "character-1"},
            {"text_id": "text-1", "character_id": "character-2"},
        ])
        self.assertEqual(result["tail_links"], [{"text_id": "text-0", "tail_id": "tail-0"}])

    def test_dropped_regions_remap_ids_and_remove_their_links(self):
        raw = {**raw_prediction(), "characters": [[500, 500, 600, 600], [50, 140, 95, 199], [1, 1, 20, 20]]}
        raw["text_character_associations"] = [[0, 0], [1, 2]]
        result = self.normalize(raw, ["A", "B"])
        self.assertEqual([c["id"] for c in result["characters"]], ["character-0", "character-1"])
        self.assertEqual([c["cluster_id"] for c in result["characters"]], ["cluster-0", "cluster-1"])
        self.assertEqual(result["speaker_links"], [{"text_id": "text-1", "character_id": "character-1"}])
        self.assertEqual(result["dropped_regions"], {"panels": 0, "texts": 0, "characters": 1, "tails": 0})

    def test_dropped_text_keeps_ocr_aligned_with_surviving_boxes(self):
        raw = {**raw_prediction(), "texts": [[300, 300, 310, 310], [50, 110, 90, 130]]}
        result = self.normalize(raw, ["GONE", "KEPT"])
        self.assertEqual([(t["id"], t["text"], t["is_essential"]) for t in result["texts"]], [("text-0", "KEPT", False)])
        self.assertEqual(result["speaker_links"], [{"text_id": "text-0", "character_id": "character-2"}])
        self.assertEqual(result["tail_links"], [])

    def test_empty_page_is_valid(self):
        raw = {key: [] for key in raw_prediction()}
        result = self.normalize(raw, [])
        for key in ("panels", "texts", "characters", "tails", "character_clusters", "speaker_links", "tail_links"):
            self.assertEqual(result[key], [])

    def test_input_is_not_mutated(self):
        raw = raw_prediction()
        original = deepcopy(raw)
        ocr = [" A ", "B"]
        self.normalize(raw, ocr)
        self.assertEqual(raw, original)
        self.assertEqual(ocr, [" A ", "B"])

    def test_model_contract_violations_raise(self):
        cases = {
            "ocr count": (raw_prediction(), ["ONLY ONE"]),
            "ocr type": (raw_prediction(), ["A", None]),
            "essential count": ({**raw_prediction(), "is_essential_text": [True]}, ["A", "B"]),
            "cluster count": ({**raw_prediction(), "character_cluster_labels": [0]}, ["A", "B"]),
            "speaker index": ({**raw_prediction(), "text_character_associations": [[0, 3]]}, ["A", "B"]),
            "negative index": ({**raw_prediction(), "text_tail_associations": [[-1, 0]]}, ["A", "B"]),
            "pair shape": ({**raw_prediction(), "text_character_associations": [[0]]}, ["A", "B"]),
            "missing key": ({k: v for k, v in raw_prediction().items() if k != "panels"}, ["A", "B"]),
        }
        for name, (raw, ocr) in cases.items():
            with self.subTest(name), self.assertRaises(AdapterError):
                self.normalize(raw, ocr)


class OutputTests(unittest.TestCase):
    def test_atomic_write_replaces_and_leaves_no_temporary(self):
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "nested" / "page.json"
            atomic_write_json(target, {"a": 1})
            atomic_write_json(target, {"a": 2})
            self.assertEqual(json.loads(target.read_text()), {"a": 2})
            self.assertEqual(list(target.parent.iterdir()), [target])

    def test_failed_write_keeps_previous_output(self):
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "page.json"
            atomic_write_json(target, {"a": 1})
            with self.assertRaises(ValueError):
                atomic_write_json(target, {"a": float("nan")})
            with patch("magi_adapter.os.replace", side_effect=OSError("full")), self.assertRaises(OSError):
                atomic_write_json(target, {"a": 3})
            self.assertEqual(json.loads(target.read_text()), {"a": 1})
            self.assertEqual(list(target.parent.iterdir()), [target])


class SafetyTests(unittest.TestCase):
    def test_environment_is_offline_and_contained_in_the_cache(self):
        env = offline_environment(Path("/private/magi-models"))
        self.assertEqual(env["HF_HUB_OFFLINE"], "1")
        self.assertEqual(env["TRANSFORMERS_OFFLINE"], "1")
        for key in ("HF_HOME", "HF_HUB_CACHE", "HF_MODULES_CACHE", "MPLCONFIGDIR", "XDG_CACHE_HOME", "TORCH_HOME"):
            self.assertTrue(env[key].startswith("/private/magi-models"), key)

    def test_only_reviewed_remote_code_is_accepted(self):
        body = b"x = 1\n"
        reviewed = {"a.py": hashlib.sha256(body).hexdigest()}
        with tempfile.TemporaryDirectory() as directory:
            snapshot = Path(directory)
            with self.assertRaises(AdapterError):
                verify_remote_code(snapshot, reviewed)
            (snapshot / "a.py").write_bytes(body)
            verify_remote_code(snapshot, reviewed)
            (snapshot / "extra.py").write_bytes(body)
            with self.assertRaises(AdapterError):
                verify_remote_code(snapshot, reviewed)
            (snapshot / "extra.py").unlink()
            (snapshot / "a.py").write_bytes(b"x = 2\n")
            with self.assertRaises(AdapterError):
                verify_remote_code(snapshot, reviewed)

    def test_reviewed_manifest_pins_full_hashes_and_revisions(self):
        self.assertEqual(len(magi_adapter.REVISION), 40)
        self.assertEqual(len(magi_adapter.OCR_PROCESSOR_REVISION), 40)
        self.assertEqual(set(magi_adapter.REVIEWED_CODE_SHA256), {
            "config.json", "configuration_magiv2.py", "modelling_magiv2.py", "processing_magiv2.py", "utils.py",
        })
        self.assertTrue(all(len(value) == 64 for value in magi_adapter.REVIEWED_CODE_SHA256.values()))

    def test_import_does_not_load_heavy_dependencies(self):
        code = (
            "import sys; sys.path.insert(0, sys.argv[1]); import magi_adapter; "
            "print([m for m in ('torch', 'transformers', 'numpy', 'PIL') if m in sys.modules])"
        )
        output = subprocess.run(
            [sys.executable, "-I", "-B", "-c", code, str(Path(magi_adapter.__file__).parent)],
            capture_output=True, text=True, check=True,
        ).stdout.strip()
        self.assertEqual(output, "[]")


class RunTests(unittest.TestCase):
    """Page loading and document assembly with an injected predictor (needs Pillow and NumPy)."""

    def setUp(self):
        try:
            import numpy  # noqa: F401
            from PIL import Image
        except ImportError:
            self.skipTest("Pillow and NumPy are not installed")
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.root = Path(self.directory.name)
        self.page = self.root / "0001.img"
        Image.new("RGB", (100, 200), (200, 30, 30)).save(self.page, format="PNG")

    def predictor(self, image):
        self.seen_shape = image.shape
        self.assertTrue((image[..., 0] == image[..., 1]).all(), "model input must be grayscale RGB")
        return raw_prediction(), ["A", "B"], {"device": "fake"}

    def test_document_records_identity_review_flag_and_scope(self):
        output = self.root / "out" / "page.json"
        document = run(self.page, output, self.predictor)
        self.assertEqual(json.loads(output.read_text()), document)
        self.assertEqual(self.seen_shape, (200, 100, 3))
        self.assertIs(document["review_required"], True)
        self.assertEqual(document["model"]["id"], "ragavsachdeva/magiv2")
        self.assertEqual(document["model"]["revision"], magi_adapter.REVISION)
        self.assertEqual(document["cluster_scope"], "single_page")
        self.assertEqual((document["source"]["width"], document["source"]["height"]), (100, 200))
        self.assertEqual(document["source"]["sha256"], hashlib.sha256(self.page.read_bytes()).hexdigest())
        self.assertEqual(document["runtime"], {"device": "fake"})

    def test_tall_strip_is_flagged_as_unreliable(self):
        from PIL import Image

        self.assertEqual(run(self.page, self.root / "a.json", self.predictor)["warnings"], [])
        Image.new("RGB", (100, 201)).save(self.page, format="PNG")
        document = run(self.page, self.root / "b.json", self.predictor)
        self.assertEqual(document["warnings"], ["tall_page_detection_unreliable"])

    def test_input_is_never_overwritten(self):
        before = self.page.read_bytes()
        with self.assertRaises(AdapterError):
            run(self.page, self.page, self.predictor)
        self.assertEqual(self.page.read_bytes(), before)

    def test_unreadable_oversized_or_missing_page_writes_nothing(self):
        output = self.root / "page.json"
        broken = self.root / "broken.img"
        broken.write_bytes(b"not an image")
        for page in (broken, self.root / "absent.img"):
            with self.subTest(page=page.name), self.assertRaises(AdapterError):
                run(page, output, self.predictor)
        with patch("magi_adapter.MAX_PIXELS", 100), self.assertRaises(AdapterError):
            run(self.page, output, self.predictor)
        self.assertFalse(output.exists())

    def test_predictor_failure_writes_nothing(self):
        output = self.root / "page.json"
        with self.assertRaises(RuntimeError):
            run(self.page, output, lambda image: (_ for _ in ()).throw(RuntimeError("cuda")))
        self.assertFalse(output.exists())

    def test_cli_reports_errors_without_a_traceback(self):
        with patch("sys.stderr") as stderr:
            code = magi_adapter.main([str(self.root / "absent.img"), str(self.root / "o.json"), "--cache-dir", str(self.root)])
        self.assertEqual(code, 2)
        self.assertTrue(stderr.write.called)


if __name__ == "__main__":
    unittest.main()
