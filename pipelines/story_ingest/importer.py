"""Import chapter files the operator already holds (folders or CBZ/ZIP) into the private corpus.

No network access. Imported pages get the same hashes, limits and manifest as downloaded ones,
and are labelled as operator-supplied so they are never mistaken for a verified web edition.
"""
from __future__ import annotations
import argparse
import hashlib
import io
import json
from pathlib import Path
import re
import shutil
import time
import zipfile

from PIL import Image

from runner import source_tree
from state import atomic_json

IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp", ".avif"}
ARCHIVE_SUFFIXES = {".cbz", ".zip"}


def natural_key(name):
    return [int(part) if part.isdigit() else part.lower() for part in re.split(r"(\d+)", name)]


def chapter_sources(directory):
    """Map chapter number to its folder or archive, using the last number in each name."""
    found = {}
    for item in sorted(Path(directory).iterdir(), key=lambda p: natural_key(p.name)):
        archive = item.is_file() and item.suffix.lower() in ARCHIVE_SUFFIXES
        if item.name.startswith(".") or not (item.is_dir() or archive):
            continue
        numbers = re.findall(r"\d+(?:\.\d+)?", item.stem if archive else item.name)
        if not numbers:
            continue
        number = "%g" % float(numbers[-1])
        if number in found:
            raise ValueError("Two sources claim chapter %s: %s and %s" % (number, found[number].name, item.name))
        found[number] = item
    return found


def read_pages(source, limit_bytes):
    """Yield (original name, bytes) in natural order without extracting archive paths."""
    if source.is_dir():
        files = [p for p in source.iterdir() if p.is_file() and not p.is_symlink() and p.suffix.lower() in IMAGE_SUFFIXES and not p.name.startswith(".")]
        for path in sorted(files, key=lambda p: natural_key(p.name)):
            if path.stat().st_size > limit_bytes:
                raise ValueError("Page exceeds byte limit: " + path.name)
            yield path.name, path.read_bytes()
        return
    try:
        with zipfile.ZipFile(source) as archive:
            members = [m for m in archive.infolist() if not m.is_dir() and Path(m.filename).suffix.lower() in IMAGE_SUFFIXES and not Path(m.filename).name.startswith(".")]
            for member in sorted(members, key=lambda m: natural_key(m.filename)):
                with archive.open(member) as handle:
                    data = handle.read(limit_bytes + 1)
                if len(data) > limit_bytes:
                    raise ValueError("Page exceeds byte limit inside archive")
                yield Path(member.filename).name, data
    except zipfile.BadZipFile as error:
        raise ValueError("Unreadable archive: " + source.name) from error


def verify_image(data, max_pixels):
    try:
        with Image.open(io.BytesIO(data)) as image:
            width, height = image.size
            if width * height > max_pixels:
                raise ValueError("Image exceeds pixel budget")
            image.verify()
    except ValueError:
        raise
    except Exception as error:
        raise ValueError("Page is not a readable image") from error
    return width, height


def import_chapter(root, config, entry, source):
    root = Path(root).resolve()
    maximum = config.get("max_image_bytes", 12 * 1024 * 1024)
    directory = root / "chapters" / entry["key"]
    staging = directory / "import.part"
    if staging.exists():
        shutil.rmtree(staging)
    staging.mkdir(parents=True)
    pages = []
    try:
        for name, data in read_pages(Path(source), maximum):
            number = len(pages) + 1
            if number > config.get("max_pages_per_chapter", 500):
                raise ValueError("Chapter exceeds page limit")
            if shutil.disk_usage(root).free < config.get("min_free_bytes", 0) + len(data):
                raise ValueError("STORAGE_PAUSED: free-space reserve reached")
            width, height = verify_image(data, config.get("max_image_pixels", 40000000))
            (staging / ("%04d.img" % number)).write_bytes(data)
            pages.append({"number": number, "path": "chapters/%s/pages/%04d.img" % (entry["key"], number), "original_name": name,
                          "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest(), "width_hint": width, "height_hint": height})
        if not pages:
            raise ValueError("No page images found in " + Path(source).name)
        target = directory / "pages"
        if target.exists():
            shutil.rmtree(target)
        staging.rename(target)
    finally:
        if staging.exists():
            shutil.rmtree(staging)
    manifest = {"schema": 1, "chapter": entry, "total_pages": len(pages), "requested_pages": len(pages), "complete": True, "pages": pages,
                "origin": {"kind": "operator_supplied_files", "name": Path(source).name}, "permission": config.get("permission"), "imported_at": time.time()}
    atomic_json(directory / "source.json", manifest)
    return manifest


def local_files(root, config, directory, quiet_seconds=120):
    """Return a provider that imports one chapter when its file is present, settled and readable."""
    def provide(entry):
        source = chapter_sources(directory).get("%g" % float(entry["number"]))
        if source is None or time.time() - source.stat().st_mtime < quiet_seconds:
            return False
        try:
            import_chapter(root, config, entry, source)
        except ValueError as error:
            if "STORAGE_PAUSED" in str(error):
                raise
            print(json.dumps({"chapter": entry["number"], "not_ready": str(error)[:200]}), flush=True)
            return False
        return True
    return provide


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", required=True)
    parser.add_argument("--from", dest="source", required=True, help="folder holding one folder or CBZ/ZIP per chapter")
    args = parser.parse_args()
    config = json.loads(Path(args.config).read_text())
    root = Path(config["data_root"]).resolve()
    repository = source_tree()
    if root == repository or repository in root.parents:
        raise SystemExit("Use a private data directory outside the source-code tree")
    catalogue = json.loads((root / "catalog.json").read_text())
    entries = {entry["number"]: entry for entry in catalogue["chapters"]}
    found = chapter_sources(args.source)
    for number in sorted(found, key=float):
        if number not in entries:
            print(json.dumps({"chapter": number, "skipped": "not in catalogue"}))
            continue
        manifest = import_chapter(root, config, entries[number], found[number])
        print(json.dumps({"chapter": number, "pages": len(manifest["pages"])}))


if __name__ == "__main__":
    main()
