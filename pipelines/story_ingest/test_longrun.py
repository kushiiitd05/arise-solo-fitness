import json
import os
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import Mock
import zipfile

from feeder import Feeder
from importer import local_files
from magi_worker import dialogue_hint, handle
from runner import Pipeline
from state import Store, atomic_json
from test_importer import CONFIG, png
from test_remote import FakeRemote, make_chapter
from vision import repair_observation, validate_observation


def entry(number):
    return {'key': 'k' + number, 'number': number, 'release_id': 'r' + number, 'edition_group': 'g'}


class TempRoot(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        base = Path(self.tmp.name).resolve()
        self.root, self.files = base / 'corpus', base / 'files'
        self.root.mkdir()
        self.files.mkdir()

    def tearDown(self):
        self.tmp.cleanup()

    def archive(self, number, age=600, data=None):
        path = self.files / ('Series %s - Chapter %s [Group].cbz' % (number, number))
        if data is None:
            with zipfile.ZipFile(path, 'w') as handle:
                handle.writestr('001.png', png('red'))
        else:
            path.write_bytes(data)
        then = time.time() - age
        os.utime(path, (then, then))
        return path


class LocalFileTests(TempRoot):
    def test_imports_a_settled_archive(self):
        self.assertTrue(local_files(self.root, CONFIG, self.files)(entry('1')) if self.archive('1') else False)
        self.assertTrue((self.root / 'chapters/k1/source.json').exists())

    def test_absent_recent_or_truncated_archives_are_not_ready(self):
        self.archive('2', age=1)
        self.archive('3', data=b'PK\x03\x04partial')
        provide = local_files(self.root, CONFIG, self.files, quiet_seconds=120)
        for number in ('1', '2', '3'):
            self.assertFalse(provide(entry(number)))
            self.assertFalse((self.root / ('chapters/k%s/source.json' % number)).exists())


class FeederGapTests(TempRoot):
    def test_ships_the_next_available_chapter_past_a_missing_one(self):
        self.archive('2')
        remote = FakeRemote()
        feeder = Feeder(self.root, {'download': False, 'keep_local_pages': False, 'max_buffer': 500}, remote,
                        lambda e: self.fail('must not download'), local_files(self.root, CONFIG, self.files))
        self.assertEqual(feeder.step([entry('1'), entry('2')]), 'shipped')
        self.assertEqual(remote.sent, ['k2'])
        self.assertEqual(feeder.step([entry('1'), entry('2')]), 'waiting_files')


class AnalyzeOrderTests(TempRoot):
    def pipeline(self, numbers):
        pipe = object.__new__(Pipeline)
        pipe.root, pipe.store, pipe.embedding = self.root, Store(self.root), None
        pipe.config = {'max_chapter': 10, 'ocr': {}, 'poll_seconds': 0}
        pipe.backend = Mock()
        pipe.backend.verify.return_value = {}
        atomic_json(self.root / 'catalog.json', {'catalogue_complete': True, 'chapters': [entry(n) for n in numbers]})
        self.addCleanup(pipe.store.close)
        return pipe

    def ship(self, number):
        directory = self.root / 'chapters' / ('k' + number)
        directory.mkdir(parents=True, exist_ok=True)
        (directory / 'shipped.ok').write_text('{}')

    def test_a_missing_chapter_does_not_block_later_ones_and_is_picked_up_on_arrival(self):
        pipe = self.pipeline(['3', '1', '2'])
        order = []
        self.ship('1')
        self.ship('3')

        def process(item, max_pages, deadline):
            order.append(item['number'])
            pipe.store.chapter(item['key'], item['number'], 'machine_complete')
            if item['number'] == '3':
                self.ship('2')

        pipe.process_chapter = process
        self.assertEqual(pipe.analyze(once=True), 3)
        self.assertEqual(order, ['1', '3', '2'])

    def test_a_failing_chapter_is_left_for_review_without_looping(self):
        pipe = self.pipeline(['1', '2'])
        self.ship('1')
        self.ship('2')

        def process(item, max_pages, deadline):
            if item['number'] == '1':
                raise ValueError('bad')

        pipe.process_chapter = process
        self.assertEqual(pipe.analyze(once=True), 1)


class AskTests(unittest.TestCase):
    def pipeline(self, outcomes):
        pipe = object.__new__(Pipeline)
        pipe.config = {'backend': {'predict': 600}}
        pipe.backend = Mock()
        pipe.backend.generate.side_effect = outcomes
        return pipe

    def test_rejected_output_is_retried_with_different_sampling_and_more_room(self):
        pipe = self.pipeline([ValueError('token limit'), ({'ok': 1}, {})])
        value, _ = pipe.ask('p', {}, lambda v: v)
        self.assertEqual(value, {'ok': 1})
        first, second = pipe.backend.generate.call_args_list
        self.assertEqual(first.kwargs['temperature'], 0)
        self.assertGreater(second.kwargs['temperature'], 0)
        self.assertGreater(second.kwargs['predict'], first.kwargs['predict'])

    def test_gives_up_after_a_bounded_number_of_attempts(self):
        pipe = self.pipeline([ValueError('x')] * 5)
        with self.assertRaises(ValueError):
            pipe.ask('p', {}, lambda v: v)
        self.assertEqual(pipe.backend.generate.call_count, 3)


class RepairTests(unittest.TestCase):
    def test_only_removes_unsupported_claims(self):
        actor = {'id': 'a', 'name': None, 'appearance': 'x', 'bbox': [1, 1, 9, 9], 'name_evidence': None}
        value = {'scene': 's', 'actions': [], 'uncertainties': [], 'characters': [
            actor, {**actor, 'id': 'b', 'bbox': [9, 9, 1, 1]}, {**actor, 'id': 'c', 'name': 'Guess'}, dict(actor)]}
        repaired = repair_observation(value)
        validate_observation(repaired)
        self.assertEqual([c['id'] for c in repaired['characters']], ['a', 'c'])
        self.assertIsNone(repaired['characters'][1]['name'])
        self.assertEqual(len(value['characters']), 4)
        self.assertEqual(repaired['repairs'], 3)


class MagiTests(unittest.TestCase):
    def test_hint_reads_essential_text_top_to_bottom(self):
        texts = [{'text': 'second', 'bbox': [0, 50, 9, 60], 'is_essential': True},
                 {'text': 'BOOM', 'bbox': [0, 0, 9, 9], 'is_essential': False},
                 {'text': 'first', 'bbox': [0, 20, 9, 30], 'is_essential': True}]
        self.assertEqual(dialogue_hint({'texts': texts}), 'first / second')
        self.assertEqual(dialogue_hint({'texts': texts[1:2]}), 'BOOM')

    def test_worker_reports_a_rejected_page_without_dying(self):
        def analyse(page, output):
            raise ValueError('Malformed box')

        reply = handle(json.dumps({'id': '1', 'image_path': 'p', 'output_path': 'o'}), analyse)
        self.assertEqual((reply['id'], reply['ok']), ('1', False))


class RegionHintTests(TempRoot):
    def run_page(self, magi):
        from PIL import Image
        from state import file_hash
        make_chapter(self.root)
        original = self.root / 'chapters/k1/pages/0001.img'
        Image.new('RGB', (200, 300), 'white').save(original, 'PNG')
        pipe = object.__new__(Pipeline)
        pipe.root, pipe.embedding, pipe.magi = self.root, None, magi
        pipe.config = {'tile_height': 1440, 'tile_overlap': 100, 'ocr': {}, 'backend': {'context': 1, 'predict': 600}}
        pipe.backend = Mock(identity={})
        pipe.backend.generate.return_value = ({'scene': 's', 'actions': [], 'characters': [], 'uncertainties': []}, {})
        pipe.stage = lambda key, inputs, output, function: function()
        pipe.ocr = lambda *a: {'text': 'garbled'}
        result = pipe.page({'key': 'k1', 'number': '1'}, {'number': 1, 'path': 'chapters/k1/pages/0001.img', 'sha256': file_hash(original)})
        return result['regions'][0], pipe.backend.generate.call_args.args[0]

    def test_magi_dialogue_replaces_the_ocr_hint(self):
        magi = Mock()
        magi.analyse.return_value = {'available': True, 'text': 'We rest here.', 'model': 'm'}
        region, prompt = self.run_page(magi)
        self.assertEqual((region['text_hint'], region['text_hint_source']), ('We rest here.', 'magi'))
        self.assertIn('We rest here.', prompt)
        self.assertNotIn('garbled', prompt)

    def test_a_page_magi_rejects_falls_back_to_ocr(self):
        magi = Mock()
        magi.analyse.return_value = {'available': False}
        region, _ = self.run_page(magi)
        self.assertEqual((region['text_hint'], region['text_hint_source']), ('garbled', 'tesseract'))


if __name__ == '__main__':
    unittest.main()
