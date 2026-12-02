"""Offline regression tests: synthetic fixtures, temporary stores, no model/network calls.

Run with: python3 -m unittest discover -s pipelines/story_ingest -p test_pipeline.py -v
"""
from __future__ import annotations

import copy
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import Mock, patch

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import runner
import state
import vision


def observation():
    return {
        "scene": "An unnamed person stands in a room.",
        "actions": [{"description": "A person stands.", "evidence": "Visible upright figure."}],
        "characters": [{"id": "local-1", "name": None, "appearance": "Dark coat",
                        "bbox": [100, 100, 800, 900], "name_evidence": None}],
        "uncertainties": ["Identity is unknown."],
    }


def summary(ref="r1"):
    return {"summary": "A person stands in a room.",
            "facts": [{"description": "A person stands.", "evidence_ids": [ref]}],
            "uncertainties": []}


class StoreTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.store = state.Store(self.root)
        self.tokens = {}
        self.addCleanup(self.tmp.cleanup)
        self.addCleanup(self.store.close)

    def claim(self, key, digest, **kwargs):
        token = self.store.claim(key, digest, **kwargs)
        self.tokens[key, digest] = token
        return token

    def finish(self, key, digest, output, value):
        return self.store.finish(key, digest, output, value, lease_token=self.tokens[key, digest])

    def fail_stage(self, key, digest, error, delay):
        return self.store.fail(key, digest, error, delay, lease_token=self.tokens[key, digest])

    def row(self):
        return self.store.db.execute("SELECT * FROM stages WHERE job_key='job'").fetchone()

    def test_fingerprint_ignores_mapping_order_but_not_values(self):
        self.assertEqual(state.fingerprint({"b": 2, "a": 1}), state.fingerprint({"a": 1, "b": 2}))
        self.assertNotEqual(state.fingerprint({"a": 1}), state.fingerprint({"a": 2}))

    def test_two_connections_cannot_claim_an_active_lease(self):
        other = state.Store(self.root)
        try:
            with patch.object(state.time, "time", return_value=100):
                self.claim("job", "digest", lease_seconds=10)
                with self.assertRaises(state.DeferredStage):
                    other.claim("job", "digest", lease_seconds=10)
            self.assertEqual(self.row()["attempts"], 1)
        finally:
            other.close()

    def test_expired_crash_lease_can_be_reclaimed(self):
        with patch.object(state.time, "time", return_value=100):
            self.claim("job", "digest", lease_seconds=10)
        with patch.object(state.time, "time", return_value=111):
            self.claim("job", "digest", lease_seconds=10)
        self.assertEqual(self.row()["attempts"], 2)
        self.assertEqual(self.row()["status"], "running")

    def test_expired_worker_cannot_finish_or_fail_a_new_owners_stage(self):
        other = state.Store(self.root)
        target = self.root / "out.json"
        try:
            with patch.object(state.time, "time", return_value=100):
                stale_token = self.store.claim("job", "digest", lease_seconds=10)
            with patch.object(state.time, "time", return_value=111):
                active_token = other.claim("job", "digest", lease_seconds=10)
                self.assertNotEqual(stale_token, active_token)
                with self.assertRaises(state.DeferredStage):
                    self.store.finish("job", "digest", target, {"owner": "stale"}, lease_token=stale_token)
                self.store.fail("job", "digest", "stale failure", 999, lease_token=stale_token)
                self.assertEqual(self.row()["lease_token"], active_token)
                self.assertEqual(self.row()["status"], "running")
                self.assertFalse(target.exists())
                other.finish("job", "digest", target, {"owner": "active"}, lease_token=active_token)
                with self.assertRaises(state.DeferredStage):
                    self.store.finish("job", "digest", target, {"owner": "stale"}, lease_token=stale_token)
            self.assertEqual(self.store.cached("job", "digest"), {"owner": "active"})
        finally:
            other.close()

    def test_backoff_is_persisted_and_retry_budget_is_bounded(self):
        with patch.object(state.time, "time", return_value=100):
            self.claim("job", "digest", attempts=2)
            self.fail_stage("job", "digest", "temporary", delay=5)
            with self.assertRaises(state.DeferredStage):
                self.claim("job", "digest", attempts=2)
        with patch.object(state.time, "time", return_value=106):
            self.claim("job", "digest", attempts=2)
            self.fail_stage("job", "digest", "again", delay=0)
            with self.assertRaises(state.DeferredStage):
                self.claim("job", "digest", attempts=2)
        self.assertEqual(self.row()["attempts"], 2)

    def test_cache_requires_matching_fingerprint_and_file_hash(self):
        self.claim("job", "digest")
        target = self.root / "out.json"
        self.finish("job", "digest", target, {"ok": True})
        self.assertEqual(self.store.cached("job", "digest"), {"ok": True})
        self.assertIsNone(self.store.cached("job", "other"))
        target.write_text('{"ok": false}')
        self.assertIsNone(self.store.cached("job", "digest"))

    def test_corrupted_committed_output_gets_fresh_recovery_budget(self):
        self.claim("job", "digest", attempts=1)
        target = self.root / "out.json"
        self.finish("job", "digest", target, {"ok": True})
        target.write_text("interrupted data")
        self.assertIsNone(self.store.cached("job", "digest"))
        self.claim("job", "digest", attempts=1)
        self.assertEqual(self.row()["attempts"], 1)
        self.finish("job", "digest", target, {"recovered": True})
        self.assertEqual(self.store.cached("job", "digest"), {"recovered": True})

    def test_output_commit_failure_never_marks_done(self):
        self.claim("job", "digest")
        with patch.object(state.os, "replace", side_effect=OSError("simulated crash")):
            with self.assertRaises(OSError):
                self.finish("job", "digest", self.root / "out.json", {"ok": True})
        self.assertEqual(self.row()["status"], "running")
        self.assertIsNone(self.store.cached("job", "digest"))

    def test_output_destination_cannot_escape_store(self):
        self.claim("job", "digest")
        with self.assertRaises(ValueError):
            self.finish("job", "digest", self.root.parent / "outside.json", {"ok": True})

    def test_cache_does_not_follow_corrupted_ledger_path_outside_store(self):
        outside = self.root / "outside-area"
        outside.mkdir()
        outside_file = outside / "secret.json"
        outside_file.write_text('{"should_not_read": true}')
        nested = state.Store(self.root / "corpus")
        try:
            token = nested.claim("job", "digest")
            nested.finish("job", "digest", nested.root / "out.json", {"ok": True}, lease_token=token)
            nested.db.execute("UPDATE stages SET output=?,output_hash=?", ("../outside-area/secret.json", state.file_hash(outside_file)))
            self.assertIsNone(nested.cached("job", "digest"))
        finally:
            nested.close()


class EvidenceTests(unittest.TestCase):
    def test_valid_anonymous_actor_and_named_actor_with_evidence(self):
        value = observation()
        self.assertIs(vision.validate_observation(value), value)
        value["characters"][0].update(name="Ada", name_evidence='Visible text: "Ada"')
        self.assertIs(vision.validate_observation(value), value)

    def test_named_actor_requires_nonempty_explicit_evidence(self):
        for evidence in (None, "", "  ", 17):
            with self.subTest(evidence=evidence):
                value = observation()
                value["characters"][0].update(name="Ada", name_evidence=evidence)
                with self.assertRaises(ValueError):
                    vision.validate_observation(value)

    def test_duplicate_local_identity_is_rejected(self):
        value = observation()
        value["characters"].append(copy.deepcopy(value["characters"][0]))
        with self.assertRaises(ValueError):
            vision.validate_observation(value)

    def test_malformed_nonfinite_or_degenerate_boxes_are_rejected(self):
        boxes = ([0, 0, 1], [0, 0, 1, 1, 2], [0, 0, float("nan"), 100],
                 [0, 0, float("inf"), 100], [False, 0, 20, 30],
                 [-1, 0, 20, 30], [0, 0, 1001, 30], [10, 0, 10, 30],
                 [20, 0, 10, 30], [0, 10, 30, 10], "0,0,10,10")
        for box in boxes:
            with self.subTest(box=box):
                value = observation()
                value["characters"][0]["bbox"] = box
                with self.assertRaises(ValueError):
                    vision.validate_observation(value)

    def test_valid_summary_retains_original_evidence_ids(self):
        value = summary()
        self.assertIs(vision.validate_summary(value, {"r1"}), value)

    def test_missing_or_invented_summary_references_are_rejected(self):
        for refs in ([], ["invented"], None, "r1"):
            with self.subTest(refs=refs):
                value = summary()
                value["facts"][0]["evidence_ids"] = refs
                with self.assertRaises(ValueError):
                    vision.validate_summary(value, {"r1"})

    def test_malformed_summary_facts_raise_validation_error(self):
        for fact in (None, 1, "r1", ["r1"], {"description": "text", "evidence_ids": [["r1"]]}):
            with self.subTest(fact=fact):
                value = summary()
                value["facts"] = [fact]
                with self.assertRaises(ValueError):
                    vision.validate_summary(value, {"r1"})

    def test_summary_word_budget_and_uncertainty_types(self):
        value = summary()
        value["summary"] = "word " * 221
        with self.assertRaises(ValueError):
            vision.validate_summary(value, {"r1"})
        value = summary()
        value["uncertainties"] = [123]
        with self.assertRaises(ValueError):
            vision.validate_summary(value, {"r1"})


class TileTests(unittest.TestCase):
    def test_long_strip_tiles_cover_every_row_without_gaps(self):
        for height, tile_height, overlap in ((50, 100, 10), (100, 100, 0),
                                             (101, 100, 10), (10001, 1800, 150),
                                             (250, 100, 99)):
            with self.subTest(height=height, overlap=overlap):
                boxes = list(runner.tile_boxes(640, height, tile_height, overlap))
                self.assertEqual(boxes[0][1], 0)
                self.assertEqual(boxes[-1][3], height)
                for index, (left, top, right, bottom) in enumerate(boxes):
                    self.assertEqual((left, right), (0, 640))
                    self.assertTrue(0 <= top < bottom <= height)
                    if index:
                        self.assertEqual(boxes[index - 1][3] - top, overlap)
                        self.assertGreater(top, boxes[index - 1][1])

    def test_invalid_tile_geometry_is_rejected(self):
        for geometry in ((0, 100, 100, 0), (10, 0, 100, 0), (10, 100, 99, 0),
                         (10, 100, 100, -1), (10, 100, 100, 100)):
            with self.subTest(geometry=geometry):
                with self.assertRaises(ValueError):
                    list(runner.tile_boxes(*geometry))


class BackendTests(unittest.TestCase):
    def setUp(self):
        self.backend = vision.Ollama({"url": "http://127.0.0.1:1", "model": "offline-test"})

    def test_absent_model_fails_without_automatic_pull(self):
        self.backend.request = Mock(return_value={"models": []})
        with self.assertRaisesRegex(vision.BackendUnavailable, "automatic pulls are disabled"):
            self.backend.verify()
        self.backend.request.assert_called_once_with("/api/tags", timeout=15)

    def test_model_without_vision_capability_is_rejected(self):
        self.backend.request = Mock(side_effect=[{"models": [{"name": "offline-test", "digest": "abc"}]},
                                                 {"capabilities": ["completion"]}])
        with self.assertRaisesRegex(vision.BackendUnavailable, "vision capability"):
            self.backend.verify()

    def test_incomplete_truncated_or_malformed_generation_is_rejected(self):
        self.backend.identity = {"name": "offline-test", "digest": "abc", "capabilities": ["vision"]}
        responses = ({"done": False, "response": "{}"},
                     {"done": True, "done_reason": "length", "response": "{}"},
                     {"done": True, "response": '{"truncated":'})
        for response in responses:
            with self.subTest(response=response):
                self.backend.request = Mock(return_value=response)
                with self.assertRaises(ValueError):
                    self.backend.generate("offline fixture", vision.SCHEMA)


class PipelineTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.base = Path(self.tmp.name)
        self.root = self.base / "private-corpus"
        config = {"data_root": str(self.root), "backend": {"url": "http://127.0.0.1:1", "model": "offline-test", "context": 8192, "predict": 650},
                  "min_free_bytes": 0, "max_data_bytes": 10**9,
                  "max_chapter_retries": 2, "retry_delay_seconds": 0, "ocr": {},
                  "tile_height": 100, "tile_overlap": 10}
        self.config_path = self.base / "config.json"
        self.config_path.write_text(json.dumps(config))
        self.pipe = runner.Pipeline(self.config_path)
        self.pipe.disk_guard = Mock()
        self.addCleanup(self.tmp.cleanup)
        self.addCleanup(self.pipe.close)

    def test_successful_stage_is_resumed_without_reexecution(self):
        work = Mock(return_value={"result": 42})
        output = self.root / "out.json"
        self.assertEqual(self.pipe.stage("job", {"input": 1}, output, work), {"result": 42})
        self.assertEqual(self.pipe.stage("job", {"input": 1}, output, work), {"result": 42})
        work.assert_called_once()

    def test_failed_stage_retries_are_bounded_across_calls(self):
        work = Mock(side_effect=RuntimeError("offline fixture failure"))
        output = self.root / "out.json"
        for _ in range(2):
            with self.assertRaisesRegex(RuntimeError, "fixture failure"):
                self.pipe.stage("job", {"input": 1}, output, work)
        with self.assertRaises(state.DeferredStage):
            self.pipe.stage("job", {"input": 1}, output, work)
        self.assertEqual(work.call_count, 2)

    def test_corrupt_or_missing_embedding_vector_is_recomputed(self):
        vector = self.root / "embedding.npy"
        output = self.root / "embedding.json"
        def encode():
            vector.write_bytes(b"synthetic-vector-v1")
            return {"vector_path": "embedding.npy", "vector_hash": state.file_hash(vector)}
        work = Mock(side_effect=encode)
        self.pipe.stage("embedding", {"input": 1}, output, work)
        vector.write_bytes(b"corrupt-vector")
        self.pipe.stage("embedding", {"input": 1}, output, work)
        vector.unlink()
        self.pipe.stage("embedding", {"input": 1}, output, work)
        self.assertEqual(work.call_count, 3)
        self.assertEqual(vector.read_bytes(), b"synthetic-vector-v1")

    def test_private_corpus_cannot_be_placed_elsewhere_in_repository(self):
        config = json.loads(self.config_path.read_text())
        forbidden = runner.source_tree() / "offline-fixture-must-not-be-created"
        config["data_root"] = str(forbidden)
        self.config_path.write_text(json.dumps(config))
        with self.assertRaisesRegex(ValueError, "outside the source-code tree"):
            runner.Pipeline(self.config_path)
        self.assertFalse(forbidden.exists())

    def test_oversized_summary_combine_fails_before_backend_call(self):
        group = {**summary(), "allowed_evidence_ids": ["r1"]}
        group["facts"][0]["description"] = "x" * 25000
        self.pipe.backend.generate = Mock(return_value=(summary(), {}))
        with self.assertRaisesRegex(ValueError, "budget"):
            self.pipe.combine("chapter", [group], self.root / "summary.json")
        self.pipe.backend.generate.assert_not_called()

    def test_hash_mismatch_stops_before_image_decode_or_backend(self):
        source = self.root / "synthetic.img"
        source.write_bytes(b"synthetic non-image fixture")
        with patch.object(runner.Image, "open") as decode:
            with self.assertRaisesRegex(ValueError, "hash mismatch"):
                self.pipe.page({"key": "chapter"}, {"number": 1, "path": "synthetic.img", "sha256": "0" * 64})
            decode.assert_not_called()

    def test_input_page_path_cannot_escape_private_root(self):
        outside = self.base / "outside.img"
        outside.write_bytes(b"synthetic fixture")
        with self.assertRaises(ValueError):
            self.pipe.page({"key": "chapter"}, {"number": 1, "path": "../outside.img", "sha256": state.file_hash(outside)})

    def prepare_manifest(self, numbers, total, complete):
        entry = {"key": "group-test-ch-1", "number": "1", "edition_group": "test", "release_id": "100"}
        directory = self.root / "chapters" / entry["key"]
        directory.mkdir(parents=True)
        source = directory / "fixture.img"
        source.write_bytes(b"synthetic non-image fixture")
        pages = [{"number": n, "path": str(source.relative_to(self.root)), "sha256": state.file_hash(source)} for n in numbers]
        state.atomic_json(directory / "source.json", {"chapter": entry, "total_pages": total,
                           "complete": complete, "pages": pages})
        self.pipe.source = Mock(side_effect=ValueError("Fixture requires source restaging"))
        def page_record(chapter, item):
            return {"regions": [{"evidence_id": f"r{item['number']}", "characters": []}]}
        self.pipe.page = Mock(side_effect=page_record)
        self.pipe.synthesize = Mock(return_value={**summary(), "allowed_evidence_ids": ["r1"]})
        self.pipe.combine = Mock(side_effect=lambda *args: {**summary(), "allowed_evidence_ids": ["r1"]})
        return entry, directory

    def test_pilot_receipts_cannot_claim_full_chapter_coverage(self):
        entry, directory = self.prepare_manifest([1], total=3, complete=False)
        with patch.object(runner, "log"):
            result = self.pipe.chapter(entry, max_pages=1)
        self.assertTrue(result["partial"])
        self.assertEqual(result["processed_pages"], 1)
        self.assertFalse(json.loads((directory / "validation.json").read_text())["all_pages_processed"])
        self.assertEqual(self.pipe.store.status()["chapters"][0]["status"], "pilot_complete")

    def test_duplicate_page_numbers_cannot_claim_full_coverage(self):
        entry, _ = self.prepare_manifest([1, 1], total=2, complete=True)
        with patch.object(runner, "log"):
            with self.assertRaises(ValueError):
                self.pipe.chapter(entry)

    def test_partial_manifest_is_restaged_for_full_run(self):
        entry, _ = self.prepare_manifest([1], total=3, complete=False)
        with self.assertRaisesRegex(ValueError, "restaging"):
            self.pipe.chapter(entry)
        self.pipe.source.assert_called_once()
        self.pipe.page.assert_not_called()

    def test_manifest_release_edition_and_hash_are_revalidated(self):
        entry, directory = self.prepare_manifest([1], total=1, complete=True)
        manifest = json.loads((directory / "source.json").read_text())
        for field in ("release_id", "edition_group", "key"):
            with self.subTest(field=field):
                changed = copy.deepcopy(manifest)
                changed["chapter"][field] = "changed"
                with self.assertRaises(ValueError):
                    runner.validate_source_manifest(changed, entry, self.root)
        manifest["pages"][0]["sha256"] = "0" * 64
        with self.assertRaisesRegex(ValueError, "hash mismatch"):
            runner.validate_source_manifest(manifest, entry, self.root)

    def test_manifest_symlink_cannot_escape_private_root(self):
        entry, directory = self.prepare_manifest([1], total=1, complete=True)
        outside = self.base / "outside.img"
        outside.write_bytes(b"synthetic fixture")
        link = self.root / "linked.img"
        link.symlink_to(outside)
        manifest = json.loads((directory / "source.json").read_text())
        manifest["pages"][0].update(path="linked.img", sha256=state.file_hash(outside))
        with self.assertRaisesRegex(ValueError, "escapes private corpus"):
            runner.validate_source_manifest(manifest, entry, self.root)


@unittest.skipUnless(shutil.which("node"), "Node is required for offline URL policy tests")
class SourcePolicyTests(unittest.TestCase):
    def call_policy(self, name, url):
        # Evaluate only the pure URL helpers: never import Playwright or run source.mjs.
        script = r"""
const fs = require('node:fs'); const vm = require('node:vm');
const text = fs.readFileSync(process.argv[1], 'utf8');
const names = ['sourceUrl', 'imageUrl'];
const helpers = names.map(name => text.split('\n').find(line => line.startsWith('function ' + name + '('))).join('\n');
if (helpers.includes('undefined')) throw new Error('URL helper not found');
const context = {URL, config: {image_hosts: ['kkplayer.wtf', 'comix.to']}};
vm.createContext(context); vm.runInContext(helpers, context);
try { context[process.argv[2]](process.argv[3]); process.stdout.write('allowed'); }
catch { process.stdout.write('rejected'); }
"""
        result = subprocess.run(["node", "-e", script, str(HERE / "source.mjs"), name, url],
                                capture_output=True, text=True, timeout=10, check=True)
        return result.stdout

    def test_image_origins_require_https_allowlisted_host_and_no_credentials(self):
        for url, expected in (("https://cdn.kkplayer.wtf/page.webp", "allowed"),
                              ("https://evilkkplayer.wtf/page.webp", "rejected"),
                              ("https://kkplayer.wtf.evil.test/page.webp", "rejected"),
                              ("http://kkplayer.wtf/page.webp", "rejected"),
                              ("https://user:secret@kkplayer.wtf/page.webp", "rejected")):
            with self.subTest(url=url):
                self.assertEqual(self.call_policy("imageUrl", url), expected)

    def test_source_navigation_rejects_foreign_origin_and_credentialed_urls(self):
        for url, expected in (("https://comix.to/title/fixture", "allowed"),
                              ("https://elsewhere.test/title/fixture", "rejected"),
                              ("http://comix.to/title/fixture", "rejected"),
                              ("https://comix.to/groups/fixture", "rejected"),
                              ("https://user:secret@comix.to/title/fixture", "rejected")):
            with self.subTest(url=url):
                self.assertEqual(self.call_policy("sourceUrl", url), expected)


if __name__ == "__main__":
    unittest.main()
