import fcntl
import json
import os
from pathlib import Path
import tempfile
import unittest

from control import resume, running_supervisor, stop, summarize
from runner import catalogue_usable, worker_command


def hold_lock(root, pid):
    handle = open(root / 'supervisor.lock', 'a+')
    fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
    handle.write(str(pid))
    handle.flush()
    return handle


class ControlTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def test_empty_corpus_reports_nothing_done(self):
        report = summarize(self.root)
        self.assertEqual(report['supervisor_running'], False)
        self.assertEqual(report['pages_staged'], 0)
        self.assertEqual(report['chapters_machine_complete'], 0)
        self.assertIsNone(report['catalogue'])

    def test_counts_staged_pages_and_catalogue_progress(self):
        pages = self.root / 'chapters' / 'a' / 'pages'
        pages.mkdir(parents=True)
        (pages / '0001.img').write_bytes(b'x')
        (pages / '0002.img.part-9').write_bytes(b'x')
        (self.root / 'catalog-progress.json').write_text(json.dumps({'releases': [{}, {}], 'expected': 3}))
        report = summarize(self.root)
        self.assertEqual(report['pages_staged'], 1)
        self.assertEqual(report['catalogue'], {'complete': False, 'releases': 2, 'expected': 3})

    def test_pilot_chapters_are_not_counted_as_complete(self):
        from state import Store
        store = Store(self.root)
        store.chapter('a', '1', 'pilot_complete', 1, 50)
        store.chapter('b', '2', 'machine_complete', 40, 40)
        store.close()
        report = summarize(self.root)
        self.assertEqual(report['chapters_machine_complete'], 1)
        self.assertEqual(report['pages_analyzed'], 41)

    def test_resume_writes_a_newer_access_marker(self):
        resume(self.root)
        self.assertIn('updated_at', json.loads((self.root / 'source-access-updated.json').read_text()))

    def test_stale_lock_file_is_not_a_running_supervisor(self):
        (self.root / 'supervisor.lock').write_text(str(os.getpid()))
        self.assertIsNone(running_supervisor(self.root))

    def test_stop_refuses_to_signal_an_unrelated_process(self):
        handle = hold_lock(self.root, os.getpid())
        try:
            sent = []
            with self.assertRaises(RuntimeError):
                stop(self.root, command_of=lambda pid: 'python something_else.py', kill=lambda *a: sent.append(a))
            self.assertEqual(sent, [])
        finally:
            handle.close()

    def test_stop_signals_the_verified_supervisor(self):
        handle = hold_lock(self.root, 4321)
        try:
            sent = []
            command = 'python /x/pipelines/story_ingest/supervise.py --config %s/config.json' % self.root
            self.assertEqual(stop(self.root, command_of=lambda pid: command, kill=lambda *a: sent.append(a)), 4321)
            self.assertEqual(sent[0][0], 4321)
        finally:
            handle.close()


class WorkerCommandTests(unittest.TestCase):
    settings = {'python': '/runtime/python', 'model': 'm', 'cache_dir': '/cache'}

    def test_background_mode_uses_macos_efficiency_scheduling(self):
        command = worker_command({**self.settings, 'background': True}, 'darwin')
        self.assertEqual(command[:3], ['taskpolicy', '-b', '/runtime/python'])

    def test_background_mode_is_ignored_elsewhere_and_by_default(self):
        self.assertEqual(worker_command({**self.settings, 'background': True}, 'linux')[0], '/runtime/python')
        self.assertEqual(worker_command(self.settings, 'darwin')[0], '/runtime/python')

class CatalogueGateTests(unittest.TestCase):
    def test_only_complete_or_range_verified_catalogues_are_usable(self):
        self.assertTrue(catalogue_usable({'catalogue_complete': True}))
        self.assertTrue(catalogue_usable({'catalogue_complete': False, 'requested_range_verified': True, 'unlisted_releases': 1}))
        self.assertFalse(catalogue_usable({'catalogue_complete': False, 'requested_range_verified': True}))
        self.assertFalse(catalogue_usable({'catalogue_complete': False, 'unlisted_releases': 1}))


if __name__ == '__main__':
    unittest.main()
