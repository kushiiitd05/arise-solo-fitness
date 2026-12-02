"""Pure feature/output checks; no Transformers load or network access."""

from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

import numpy as np

from embedding_worker import EmbeddingWorker, atomic_save_vector, normalized_vector


class EmbeddingOutputTests(unittest.TestCase):
    def test_requested_revision_resolves_once_and_pins_the_processor(self):
        resolved = "a" * 40
        model = Mock(config=SimpleNamespace(_commit_hash=resolved))
        auto_model = Mock()
        auto_model.from_pretrained.return_value = model
        auto_processor = Mock()
        fake_torch = SimpleNamespace(set_num_threads=Mock(), device=lambda value: value)
        fake_transformers = SimpleNamespace(AutoModel=auto_model, AutoProcessor=auto_processor)
        worker = EmbeddingWorker("google/siglip2-base-patch16-224", "/cache", 4, "cpu", revision="release-tag")
        with patch.dict("sys.modules", {"torch": fake_torch, "transformers": fake_transformers}):
            worker.load()
            worker.load()
        auto_model.from_pretrained.assert_called_once_with(
            worker.model_name, cache_dir="/cache", trust_remote_code=False, revision="release-tag"
        )
        auto_processor.from_pretrained.assert_called_once_with(
            worker.model_name, cache_dir="/cache", trust_remote_code=False, revision=resolved
        )
        self.assertEqual(worker.revision, resolved)
        model.eval.assert_called_once_with()

    def test_supported_model_outputs_select_the_pooled_vector(self):
        pooled = np.array([[3.0, 4.0]], dtype=np.float32)
        tokens = np.ones((1, 16, 2), dtype=np.float32)
        outputs = [
            pooled,
            {"image_embeds": pooled, "pooler_output": np.zeros_like(pooled)},
            {"last_hidden_state": tokens, "pooler_output": pooled},
            SimpleNamespace(last_hidden_state=tokens, pooler_output=pooled),
            (tokens, pooled),
            (pooled,),
        ]
        for output in outputs:
            with self.subTest(output_type=type(output).__name__):
                vector = normalized_vector(output)
                np.testing.assert_allclose(vector, [0.6, 0.8], rtol=1e-6)
                self.assertEqual(vector.dtype, np.float32)
                self.assertEqual(vector.shape, (2,))
                self.assertTrue(vector.flags.c_contiguous)

    def test_rejects_tokens_batches_zero_and_nonfinite_vectors(self):
        invalid = [
            np.ones((1, 16, 2)),
            np.ones((2, 2)),
            np.array([]),
            np.zeros(3),
            np.array([float("nan"), 1]),
            np.array([float("inf"), 1]),
            {"last_hidden_state": np.ones((1, 16, 2))},
        ]
        for output in invalid:
            with self.subTest(output_type=type(output).__name__):
                with self.assertRaises(ValueError):
                    normalized_vector(output)

    def test_float32_extremes_have_a_finite_unit_norm(self):
        for scale in (np.finfo(np.float32).max, np.finfo(np.float32).tiny):
            with self.subTest(scale=scale):
                vector = normalized_vector(np.array([scale, scale], dtype=np.float32))
                self.assertTrue(np.isfinite(vector).all())
                self.assertAlmostEqual(float(np.linalg.norm(vector)), 1.0, places=6)

    def test_npy_output_replaces_existing_file_without_extra_suffix(self):
        with tempfile.TemporaryDirectory() as directory:
            destination = Path(directory) / "embedding.npy"
            destination.write_bytes(b"previous incomplete output")
            expected = normalized_vector(np.array([3.0, 4.0]))
            atomic_save_vector(destination, expected)
            actual = np.load(destination, allow_pickle=False)
            np.testing.assert_array_equal(actual, expected)
            self.assertEqual(actual.dtype, np.float32)
            self.assertEqual(list(Path(directory).iterdir()), [destination])


if __name__ == "__main__":
    unittest.main()
