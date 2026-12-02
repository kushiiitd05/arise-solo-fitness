"""Prepare and verify the optional encoder once, outside the chapter worker."""
import argparse
from contextlib import redirect_stdout
import json
from pathlib import Path
import subprocess
import sys
import time
from embedding_worker import EmbeddingWorker
from state import atomic_json, file_hash


def main():
    parser = argparse.ArgumentParser(description=__doc__); parser.add_argument('--config', required=True); args = parser.parse_args()
    config = json.loads(Path(args.config).read_text()); settings = config['embedding']; root = Path(config['data_root'])
    if not settings.get('enabled'): return
    ready_file = Path(settings['ready_file']); status_file = root / 'encoder-preparation.json'
    inhibitor = None
    if sys.platform == 'darwin': inhibitor = subprocess.Popen(['caffeinate', '-i', '-w', str(__import__('os').getpid())])
    try:
        atomic_json(status_file, {'state': 'preparing', 'model': settings['model'], 'time': time.time()})
        pages = sorted(root.glob('chapters/*/pages/*.img'))
        if not pages: raise ValueError('Stage a source page for the actual encoder smoke test first')
        worker = EmbeddingWorker(settings['model'], settings['cache_dir'], settings.get('threads', 4), 'cpu', revision=settings.get('revision'))
        output = root / 'encoder-probe.npy'
        with redirect_stdout(sys.stderr): result = worker.embed({'id': 'encoder-smoke', 'image_path': str(pages[0]), 'output_path': str(output)})
        atomic_json(ready_file, {**result, 'source_hash': file_hash(pages[0]), 'vector_hash': file_hash(output), 'verified_at': time.time()})
        atomic_json(status_file, {'state': 'ready', 'model': result['model'], 'revision': result['revision'], 'dimension': result['dimension'], 'time': time.time()})
        print(json.dumps({'event': 'encoder_ready', 'model': result['model'], 'dimension': result['dimension']}), flush=True)
    except Exception as error:
        atomic_json(status_file, {'state': 'failed', 'error': type(error).__name__, 'time': time.time()}); raise
    finally:
        if inhibitor and inhibitor.poll() is None: inhibitor.terminate()


if __name__ == '__main__': main()
