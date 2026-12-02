import io
import json
from pathlib import Path
import tempfile
import unittest
import zipfile

from PIL import Image

from importer import chapter_sources, import_chapter
from runner import validate_source_manifest


def png(color):
    buffer = io.BytesIO()
    Image.new('RGB', (40, 60), color).save(buffer, 'PNG')
    return buffer.getvalue()


ENTRY = {'key': 'group-1-ch-7', 'number': '7', 'release_id': 'r7', 'edition_group': '1'}
CONFIG = {'max_image_bytes': 10**6, 'max_image_pixels': 10**6, 'max_pages_per_chapter': 5, 'min_free_bytes': 0,
          'max_data_bytes': 10**9, 'permission': {'basis': 'test'}}


class ImportTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        base = Path(self.tmp.name).resolve()
        self.files, self.root = base / 'files', base / 'corpus'
        self.files.mkdir()
        self.root.mkdir()

    def tearDown(self):
        self.tmp.cleanup()

    def folder(self, name, pages):
        directory = self.files / name
        directory.mkdir()
        for filename, data in pages.items():
            (directory / filename).write_bytes(data)
        return directory

    def test_folder_pages_are_naturally_ordered_and_pass_pipeline_verification(self):
        source = self.folder('7', {'10.png': png('red'), '2.png': png('blue'), 'notes.txt': b'x'})
        manifest = import_chapter(self.root, CONFIG, ENTRY, source)
        validate_source_manifest(manifest, ENTRY, self.root)
        self.assertEqual([p['original_name'] for p in manifest['pages']], ['2.png', '10.png'])
        self.assertEqual(manifest['origin']['kind'], 'operator_supplied_files')

    def test_archive_member_paths_never_leave_the_corpus(self):
        archive = self.files / 'Chapter 7.cbz'
        with zipfile.ZipFile(archive, 'w') as handle:
            handle.writestr('../../escape.png', png('red'))
        manifest = import_chapter(self.root, CONFIG, ENTRY, archive)
        self.assertEqual(manifest['pages'][0]['path'], 'chapters/group-1-ch-7/pages/0001.img')
        self.assertFalse((self.root.parent / 'escape.png').exists())

    def test_rejects_corrupt_oversized_or_empty_chapters_without_writing_a_manifest(self):
        cases = {'bad': {'1.png': b'not an image'}, 'many': {'%d.png' % i: png('red') for i in range(6)}, 'empty': {}}
        for name, pages in cases.items():
            with self.assertRaises(ValueError):
                import_chapter(self.root, CONFIG, ENTRY, self.folder(name, pages))
            self.assertFalse((self.root / 'chapters/group-1-ch-7/source.json').exists())

    def test_chapter_numbers_come_from_names_and_duplicates_are_refused(self):
        self.folder('Chapter 7', {})
        (self.files / 'ch_008.cbz').write_bytes(b'')
        (self.files / 'readme.md').write_bytes(b'')
        self.assertEqual(sorted(chapter_sources(self.files)), ['7', '8'])
        (self.files / '7.zip').write_bytes(b'')
        with self.assertRaises(ValueError):
            chapter_sources(self.files)


if __name__ == '__main__':
    unittest.main()
