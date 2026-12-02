"""Long-running coordinator with an owned SSH tunnel and explicit source-access pause."""
from __future__ import annotations
import argparse
import fcntl
import json
import os
from pathlib import Path
import signal
import subprocess
import sys
import time
import urllib.request
from urllib.parse import urlparse
from state import atomic_json

HERE = Path(__file__).resolve().parent


def ready(base):
    try:
        with urllib.request.urlopen(base.rstrip('/') + '/api/version', timeout=5) as response:
            return response.status == 200
    except OSError:
        return False


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--config', required=True)
    parser.add_argument('--max-pages', type=int, default=0)
    parser.add_argument('--chapter-limit', type=int, default=0)
    parser.add_argument('--start', type=float)
    args = parser.parse_args()
    config_file = Path(args.config).resolve(); config = json.loads(config_file.read_text())
    root = Path(config['data_root']).resolve(); root.mkdir(parents=True, exist_ok=True)
    lock = open(root / 'supervisor.lock', 'a+')
    try: fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError: raise SystemExit('Another supervisor owns this corpus')
    lock.seek(0); lock.truncate(); lock.write(str(os.getpid())); lock.flush()
    state_file = root / 'supervisor.json'
    owned = []; stopping = False

    def stop(signum, frame):
        nonlocal stopping
        stopping = True
        for process in owned:
            if process.poll() is None:
                try: os.killpg(process.pid, signal.SIGTERM)
                except ProcessLookupError: pass

    signal.signal(signal.SIGTERM, stop); signal.signal(signal.SIGINT, stop)
    deadline = time.monotonic() + config.get('max_run_hours', 120) * 3600
    attempts = 0
    log_file = open(root / 'pipeline.log', 'a', buffering=1)
    try:
        while not stopping and time.monotonic() < deadline:
            if not ready(config['backend']['url']):
                ssh = config.get('ssh')
                if not ssh:
                    atomic_json(state_file, {'state': 'waiting_backend', 'pid': os.getpid(), 'time': time.time()}); time.sleep(30); continue
                endpoint = urlparse(config['backend']['url'])
                if endpoint.hostname not in ('127.0.0.1', 'localhost') or not endpoint.port:
                    raise ValueError('SSH forwarding requires a localhost model API')
                command = ['ssh', '-N', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', '-o', 'ServerAliveInterval=30', '-o', 'ServerAliveCountMax=3', '-o', 'ExitOnForwardFailure=yes', '-L', '127.0.0.1:%d:127.0.0.1:%d' % (endpoint.port, ssh['remote_port']), ssh['alias']]
                tunnel = subprocess.Popen(command, stdout=log_file, stderr=log_file, start_new_session=True); owned.append(tunnel)
                for _ in range(15):
                    if ready(config['backend']['url']): break
                    if tunnel.poll() is not None: break
                    time.sleep(1)
                if not ready(config['backend']['url']):
                    if tunnel.poll() is None: os.killpg(tunnel.pid, signal.SIGTERM)
                    atomic_json(state_file, {'state': 'waiting_vpn_or_backend', 'pid': os.getpid(), 'time': time.time()}); time.sleep(30); continue
            profile = config.get('browser_profile')
            if profile and os.path.lexists(str(Path(profile) / 'SingletonLock')):
                atomic_json(state_file, {'state': 'waiting_source_browser_close', 'pid': os.getpid(), 'time': time.time()}); time.sleep(5); continue
            staging = not (root / 'prefetch-ready.json').exists()
            encoder_status = root / 'encoder-preparation.json'
            if encoder_status.exists() and json.loads(encoder_status.read_text()).get('state') == 'failed':
                atomic_json(state_file, {'state': 'encoder_review_required', 'pid': os.getpid(), 'time': time.time()}); return
            if not staging and config.get('embedding', {}).get('enabled') and config['embedding'].get('ready_file') and not Path(config['embedding']['ready_file']).is_file():
                atomic_json(state_file, {'state': 'waiting_encoder_preparation', 'pid': os.getpid(), 'time': time.time(), 'source_buffer': 'staged'}); time.sleep(10); continue
            command = [sys.executable, str(HERE / 'runner.py'), 'stage' if staging else 'run', '--config', str(config_file)]
            if staging: command += ['--chapter-limit', str(config.get('max_staged_chapters', 2))]
            if args.max_pages and not staging: command += ['--max-pages', str(args.max_pages)]
            if args.chapter_limit and not staging: command += ['--chapter-limit', str(args.chapter_limit)]
            if args.start is not None: command += ['--start', str(args.start)]
            worker = subprocess.Popen(command, stdout=log_file, stderr=log_file, start_new_session=True); owned.append(worker)
            atomic_json(state_file, {'state': 'staging_source_buffer' if staging else 'running', 'pid': os.getpid(), 'worker_pid': worker.pid, 'time': time.time(), 'coverage': 'pilot' if args.max_pages else 'all_available_requested'})
            inhibitor = None
            if sys.platform == 'darwin':
                inhibitor = subprocess.Popen(['caffeinate', '-i', '-w', str(worker.pid)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            while worker.poll() is None and not stopping: time.sleep(2)
            if inhibitor and inhibitor.poll() is None: inhibitor.terminate()
            if stopping: break
            code = worker.returncode
            if code == 0 and staging:
                attempts = 0
                continue
            if code == 0:
                atomic_json(state_file, {'state': 'finished', 'pid': os.getpid(), 'worker_exit': 0, 'time': time.time(), 'coverage': 'pilot' if args.max_pages else 'all_available_requested'}); return
            if code == 77:
                paused = time.time()
                atomic_json(state_file, {'state': 'waiting_normal_source_sign_in', 'pid': os.getpid(), 'time': paused, 'instruction': 'Use source.mjs login with the same private config, sign in normally and close its window.'})
                marker = root / 'source-access-updated.json'
                while not stopping and time.monotonic() < deadline:
                    if marker.exists() and marker.stat().st_mtime > paused: break
                    time.sleep(10)
                attempts = 0
                continue
            if code == 79:
                status = json.loads((root / 'status.json').read_text())
                delay = max(60, float(status.get('retry_after_seconds', 60)))
                atomic_json(state_file, {'state': 'source_rate_wait', 'pid': os.getpid(), 'retry_after_seconds': delay, 'time': time.time()})
                until = time.monotonic() + delay
                while not stopping and time.monotonic() < min(until, deadline): time.sleep(min(10, max(.1, until - time.monotonic())))
                continue
            if code == 78:
                atomic_json(state_file, {'state': 'paused_storage_or_review', 'pid': os.getpid(), 'worker_exit': code, 'time': time.time()}); return
            attempts += 1
            if attempts >= config.get('supervisor_retries', 4):
                atomic_json(state_file, {'state': 'review_required', 'pid': os.getpid(), 'worker_exit': code, 'time': time.time()}); return
            atomic_json(state_file, {'state': 'retry_wait', 'pid': os.getpid(), 'attempt': attempts, 'worker_exit': code, 'time': time.time()})
            time.sleep(min(300, attempts * config.get('retry_delay_seconds', 30)))
        atomic_json(state_file, {'state': 'stopped' if stopping else 'deadline_reached', 'pid': os.getpid(), 'time': time.time()})
    finally:
        stop(None, None)
        for process in owned:
            try: process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                if process.poll() is None: os.killpg(process.pid, signal.SIGKILL)
        log_file.close(); lock.close()


if __name__ == '__main__':
    main()
