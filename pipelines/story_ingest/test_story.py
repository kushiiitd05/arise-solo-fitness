import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock

from PIL import Image

from runner import Pipeline
from state import Store, atomic_json, file_hash
import story
from vision import repair_summary, validate_summary


class RepairSummaryTests(unittest.TestCase):
    def test_drops_invented_references_and_unsupported_facts(self):
        value = {'summary': 's', 'uncertainties': [], 'facts': [
            {'description': 'a', 'evidence_ids': ['r1', 'invented']}, {'description': 'b', 'evidence_ids': ['invented']}]}
        repaired = repair_summary(value, {'r1'})
        validate_summary(repaired, {'r1'})
        self.assertEqual(repaired['facts'], [{'description': 'a', 'evidence_ids': ['r1']}])
        self.assertEqual(len(value['facts']), 2)


class GroupingTests(unittest.TestCase):
    def test_groups_stay_within_budget_and_keep_order(self):
        lines = [{'evidence_id': str(i), 'text': 'x' * 400} for i in range(30)]
        groups = story.grouped(lines)
        self.assertTrue(all(sum(len(line['text']) for line in g) <= story.GROUP_CHARS for g in groups))
        self.assertEqual([line for g in groups for line in g], lines)


class StoryPassTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name).resolve()
        pipe = object.__new__(Pipeline)
        pipe.root, pipe.store, pipe.embedding = self.root, Store(self.root), None
        pipe.config = {'max_chapter': 10, 'ocr': {}, 'poll_seconds': 0, 'tile_height': 1440, 'tile_overlap': 100,
                       'min_free_bytes': 0, 'max_data_bytes': 10**9}
        pipe.disk_size, pipe.disk_checked = None, 0
        pipe.magi = Mock()
        pipe.magi.analyse.return_value = {'available': True, 'text': 'We leave at dawn.'}
        pipe.backend = Mock(identity={})

        def generate(prompt, schema, image=None, predict=None, temperature=0):
            reference = prompt.split('"id": "')[1].split('"')[0] if '"id": "' in prompt else prompt.split('"evidence_ids": ["')[1].split('"')[0]
            return {'summary': 'They plan.', 'facts': [{'description': 'plan', 'evidence_ids': [reference]}], 'uncertainties': []}, {}

        pipe.backend.generate.side_effect = generate
        self.pipe = pipe
        self.addCleanup(self.tmp.cleanup)
        self.addCleanup(pipe.store.close)

    def ship(self, number):
        key = 'k' + number
        pages = self.root / 'chapters' / key / 'pages'
        pages.mkdir(parents=True)
        Image.new('RGB', (200, 300), 'white').save(pages / '0001.img', 'PNG')
        entry = {'key': key, 'number': number, 'release_id': 'r' + number, 'edition_group': 'g'}
        atomic_json(pages.parent / 'source.json', {'chapter': entry, 'total_pages': 1, 'complete': True, 'pages': [
            {'number': 1, 'path': 'chapters/%s/pages/0001.img' % key, 'sha256': file_hash(pages / '0001.img')}]})
        (pages.parent / 'shipped.ok').write_text('{}')
        return entry

    def test_writes_cited_chapter_stories_and_arcs_without_the_vision_model(self):
        entries = [self.ship('1'), self.ship('2')]
        atomic_json(self.root / 'catalog.json', {'catalogue_complete': True, 'chapters': entries})
        self.assertEqual(story.run(self.pipe, once=True), 2)
        written = json.loads((self.root / 'chapters/k1/story.json').read_text())
        self.assertEqual(written['basis'], 'dialogue_only')
        self.assertEqual(written['facts'][0]['evidence_ids'], ['k1:page-0001:region-000'])
        self.assertTrue(all(call.args[2] is None for call in self.pipe.backend.generate.call_args_list))
        bible = json.loads((self.root / 'story-bible.json').read_text())
        self.assertEqual(bible['arcs'][0]['chapters'], ['1', '2'])
        self.assertEqual(self.pipe.chapter_states(), {'k1': 'waiting', 'k2': 'waiting'})

    def test_finished_stories_are_not_repeated(self):
        entries = [self.ship('1')]
        atomic_json(self.root / 'catalog.json', {'catalogue_complete': True, 'chapters': entries})
        story.run(self.pipe, once=True)
        self.assertEqual(story.run(self.pipe, once=True), 0)

    def test_refuses_to_run_without_magi(self):
        self.pipe.magi = None
        with self.assertRaises(ValueError):
            story.run(self.pipe, once=True)


if __name__ == '__main__':
    unittest.main()
