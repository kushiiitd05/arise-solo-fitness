import tempfile
from pathlib import Path
import unittest
import numpy as np
from state import Store

class RetrievalTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(); self.store = Store(Path(self.temp.name))
        self.addCleanup(self.temp.cleanup); self.addCleanup(self.store.close)
    def add(self, key, chapter=1, page=1, model='encoder', revision='v1', kind='actor', vector=None):
        return self.store.register_vector(key, key, kind, model, revision, chapter, page, 0, np.array([3.,4.]) if vector is None else vector)
    def test_similarity_is_a_candidate_and_replay_does_not_duplicate(self):
        self.assertEqual(self.add('first'), [])
        result=self.add('second',page=2)
        self.assertEqual(result[0]['evidence_id'],'first');self.assertAlmostEqual(result[0]['similarity'],1,places=5);self.assertFalse(result[0]['identity_verified'])
        self.add('second',page=2)
        self.assertEqual(self.store.db.execute('SELECT COUNT(*) FROM vectors').fetchone()[0],2)
    def test_future_chapters_pages_and_different_models_are_excluded(self):
        self.add('future-chapter',chapter=2);self.add('future-page',page=3);self.add('other-model',model='different');self.add('other-revision',revision='v2');self.add('scene',kind='scene')
        self.assertEqual(self.add('current',page=2),[])
    def test_invalid_vectors_are_rejected(self):
        for vector in [np.zeros(2),np.array([np.nan,1]),np.ones((2,2))]:
            with self.assertRaises(ValueError):self.add('bad',vector=vector)
