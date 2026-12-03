import json
from pathlib import Path
import tempfile
import unittest

from feeder import Feeder
from runner import Pipeline, SourceAccessRequired, source_tree
from state import file_hash


def make_chapter(root, key='k1', number='1', complete=True):
    pages = root / 'chapters' / key / 'pages'
    pages.mkdir(parents=True)
    (pages / '0001.img').write_bytes(b'page')
    entry = {'key': key, 'number': number, 'release_id': 'r' + number, 'edition_group': 'g'}
    manifest = {'chapter': entry, 'total_pages': 1, 'complete': complete, 'pages': [
        {'number': 1, 'path': 'chapters/%s/pages/0001.img' % key, 'sha256': file_hash(pages / '0001.img')}]}
    (root / 'chapters' / key / 'source.json').write_text(json.dumps(manifest))
    return entry


class FakeRemote:
    def __init__(self, states=None, reject=False):
        self.states, self.reject, self.sent = states or {}, reject, []

    def chapter_states(self):
        return dict(self.states)

    def send(self, key):
        self.sent.append(key)
        if self.reject:
            raise RuntimeError('verification failed')
        self.states[key] = 'waiting'


class FeederTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name).resolve()

    def tearDown(self):
        self.tmp.cleanup()

    def feeder(self, remote, source, **settings):
        return Feeder(self.root, {'max_buffer': 2, 'keep_local_pages': False, **settings}, remote, source)

    def test_stages_ships_and_removes_local_pages_only_after_remote_acceptance(self):
        entry = {'key': 'k1', 'number': '1', 'release_id': 'r1', 'edition_group': 'g'}
        remote = FakeRemote()
        feeder = self.feeder(remote, lambda e: make_chapter(self.root))
        self.assertEqual(feeder.step([entry]), 'shipped')
        self.assertEqual(remote.sent, ['k1'])
        self.assertFalse((self.root / 'chapters/k1/pages').exists())
        self.assertTrue((self.root / 'chapters/k1/source.json').exists())

    def test_keeps_local_pages_when_remote_rejects(self):
        entry = make_chapter(self.root)
        feeder = self.feeder(FakeRemote(reject=True), lambda e: self.fail('already staged'))
        with self.assertRaises(RuntimeError):
            feeder.step([entry])
        self.assertTrue((self.root / 'chapters/k1/pages/0001.img').exists())

    def test_waits_while_server_buffer_is_full(self):
        entries = [{'key': k, 'number': n} for k, n in (('a', '1'), ('b', '2'), ('c', '3'))]
        feeder = self.feeder(FakeRemote({'a': 'waiting', 'b': 'waiting'}), lambda e: self.fail('must not download'))
        self.assertEqual(feeder.step(entries), 'buffer_full')

    def test_finishes_when_every_chapter_is_on_the_server(self):
        feeder = self.feeder(FakeRemote({'a': 'done'}), lambda e: self.fail('must not download'))
        self.assertEqual(feeder.step([{'key': 'a', 'number': '1'}]), 'all_shipped')

    def test_import_only_mode_waits_for_files_instead_of_contacting_the_source(self):
        feeder = self.feeder(FakeRemote(), lambda e: self.fail('must not download'), download=False)
        self.assertEqual(feeder.step([{'key': 'a', 'number': '1'}]), 'waiting_files')

    def test_import_only_mode_ships_the_next_imported_chapter(self):
        entry = make_chapter(self.root)
        remote = FakeRemote()
        self.assertEqual(self.feeder(remote, lambda e: self.fail('must not download'), download=False).step([entry]), 'shipped')

    def test_access_gate_propagates_without_shipping(self):
        remote = FakeRemote()

        def gated(entry):
            raise SourceAccessRequired('sign in')

        with self.assertRaises(SourceAccessRequired):
            self.feeder(remote, gated).step([{'key': 'a', 'number': '1'}])
        self.assertEqual(remote.sent, [])


class AcceptTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name).resolve()
        self.entry = make_chapter(self.root)
        (self.root / 'catalog.json').write_text(json.dumps({'chapters': [self.entry]}))
        self.pipe = object.__new__(Pipeline)
        self.pipe.root = self.root
        self.pipe.config = {}

    def tearDown(self):
        self.tmp.cleanup()

    def test_accept_marks_only_hash_verified_chapters(self):
        self.pipe.accept('k1')
        self.assertTrue((self.root / 'chapters/k1/shipped.ok').exists())

    def test_accept_refuses_a_corrupted_transfer(self):
        (self.root / 'chapters/k1/pages/0001.img').write_bytes(b'truncated')
        with self.assertRaises(ValueError):
            self.pipe.accept('k1')
        self.assertFalse((self.root / 'chapters/k1/shipped.ok').exists())

class SourceTreeTests(unittest.TestCase):
    def test_repository_checkout_protects_the_whole_repo(self):
        self.assertEqual(source_tree(Path('/r/app-repo/pipelines/story_ingest')), Path('/r/app-repo'))

    def test_deployed_copy_protects_only_its_own_folder(self):
        self.assertEqual(source_tree(Path('/home/u/work/story/app')), Path('/home/u/work/story/app'))

class OrphanLeaseTests(unittest.TestCase):
    def test_new_lock_holder_reclaims_stages_left_running_by_a_killed_worker(self):
        from state import Store
        with tempfile.TemporaryDirectory() as tmp:
            store = Store(tmp)
            store.claim('job', 'digest', attempts=1)
            self.assertEqual(store.release_orphans(), 1)
            self.assertTrue(store.claim('job', 'digest', attempts=1))
            store.close()

class SynthesisEvidenceTests(unittest.TestCase):
    def test_summaries_receive_the_recognised_text_as_untrusted_bounded_evidence(self):
        from unittest.mock import Mock
        pipe = object.__new__(Pipeline)
        pipe.backend = Mock(identity={})
        pipe.backend.generate.return_value = ({'summary': 's', 'facts': [{'description': 'x', 'evidence_ids': ['r1']}], 'uncertainties': []}, {})
        pipe.stage = lambda key, inputs, output, function: function()
        record = {'evidence_id': 'r1', 'scene': 'room', 'actions': [], 'characters': [], 'uncertainties': [], 'text_hint': 'We rest here. ' + 'z' * 900}
        pipe.synthesize('k', [record], Path('unused'))
        prompt = pipe.backend.generate.call_args[0][0]
        self.assertIn('We rest here.', prompt)
        self.assertNotIn('z' * 600, prompt)
        self.assertIn('paraphrase', prompt)


if __name__ == '__main__':
    unittest.main()
