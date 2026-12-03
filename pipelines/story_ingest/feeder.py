"""Laptop half of a split run: download chapters normally, hand them to the analysis server.

The laptop only does network work. OCR, vision, embeddings and summaries run where the
corpus is stored. Local pages are removed only after the server re-verifies their hashes.
"""
from __future__ import annotations
import argparse
import fcntl
import json
import os
from pathlib import Path
import shlex
import shutil
import signal
import subprocess
import sys
import time

from importer import local_files
from runner import Pipeline, SourceAccessRequired, SourceChallenged, SourceRateLimited, log, validate_source_manifest
from state import atomic_json

HERE = Path(__file__).resolve().parent


class RemoteUnavailable(RuntimeError):
    pass


class SshRemote:
    def __init__(self, local_root, settings):
        self.root = Path(local_root)
        self.settings = settings

    def run(self, command, timeout=600):
        result = subprocess.run(command, capture_output=True, text=True, timeout=timeout)
        if result.returncode == 255 or (command[0] == "rsync" and result.returncode in (12, 30, 35)):
            raise RemoteUnavailable("Server unreachable; check the VPN")
        if result.returncode:
            raise RuntimeError("Remote step failed: %s" % (result.stderr or result.stdout)[-300:])
        return result.stdout

    def runner(self, *arguments):
        remote = " ".join(shlex.quote(part) for part in [self.settings["python"], self.settings["app"] + "/runner.py", *arguments, "--config", self.settings["config"]])
        return self.run(["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=15", self.settings["alias"], "PYTHONDONTWRITEBYTECODE=1 " + remote])

    def copy(self, sources, destination):
        self.run(["rsync", "-a", "--checksum", "-e", "ssh -o BatchMode=yes -o ConnectTimeout=15", *sources, "%s:%s" % (self.settings["alias"], destination)], timeout=1800)

    def publish_catalogue(self):
        self.copy([str(self.root / "catalog.json")], self.settings["root"] + "/")

    def chapter_states(self):
        return json.loads(self.runner("states").strip().splitlines()[-1])

    def send(self, key):
        destination = "%s/chapters/%s/" % (self.settings["root"], key)
        self.run(["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=15", self.settings["alias"], "mkdir -p " + shlex.quote(destination)])
        chapter = self.root / "chapters" / key
        self.copy([str(chapter / "source.json"), str(chapter / "pages")], destination)
        self.runner("accept", "--key", key)


class Feeder:
    def __init__(self, root, settings, remote, source, local=None):
        self.local = local
        self.root = Path(root)
        self.settings = settings
        self.remote = remote
        self.source = source

    def staged(self, entry):
        try:
            manifest = json.loads((self.root / "chapters" / entry["key"] / "source.json").read_text())
            validate_source_manifest(manifest, entry, self.root, max_total=self.settings.get("max_pages_per_chapter", 500))
            return True
        except (OSError, ValueError, KeyError):
            return False

    def step(self, entries):
        states = self.remote.chapter_states()
        pending = [item for item in entries if item["key"] not in states]
        if not pending:
            return "all_shipped"
        if sum(value == "waiting" for value in states.values()) >= self.settings.get("max_buffer", 3):
            return "buffer_full"
        if self.settings.get("download", True):
            entry = pending[0]
        else:
            # Operator files may have gaps: take the earliest chapter that is actually here.
            entry = next((item for item in pending if self.staged(item) or (self.local and self.local(item))), None)
            if entry is None:
                return "waiting_files"
        if not self.staged(entry):
            self.source(entry)
            if not self.staged(entry):
                raise RuntimeError("Downloaded chapter did not pass verification")
        self.remote.send(entry["key"])
        if not self.settings.get("keep_local_pages", True):
            shutil.rmtree(self.root / "chapters" / entry["key"] / "pages")
        log("chapter_shipped", chapter=entry["number"])
        return "shipped"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", required=True)
    args = parser.parse_args()
    config_path = Path(args.config).resolve()
    pipe = Pipeline(config_path)
    root, config = pipe.root, pipe.config
    lock = open(root / "supervisor.lock", "a+")
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        raise SystemExit("Another supervisor owns this corpus")
    lock.seek(0); lock.truncate(); lock.write(str(os.getpid())); lock.flush()
    stopping = False
    login = None

    def stop(signum, frame):
        nonlocal stopping
        stopping = True
        raise KeyboardInterrupt

    signal.signal(signal.SIGTERM, stop); signal.signal(signal.SIGINT, stop)

    def report(state, **details):
        atomic_json(root / "supervisor.json", {"state": state, "pid": os.getpid(), "time": time.time(), **details})

    def source(entry):
        entry_file = root / "entries" / (entry["key"] + ".json")
        atomic_json(entry_file, entry)
        pipe.source("chapter", entry=entry_file)

    settings = {**config["remote"], "max_pages_per_chapter": config.get("max_pages_per_chapter", 500)}
    remote = SshRemote(root, settings)
    local = local_files(root, config, settings["import_from"], settings.get("quiet_seconds", 120)) if settings.get("import_from") else None
    feeder = Feeder(root, settings, remote, source, local)
    catalogue = json.loads((root / "catalog.json").read_text())
    entries = sorted((entry for entry in catalogue["chapters"] if float(entry["number"]) <= config["max_chapter"]), key=lambda entry: float(entry["number"]))
    published = False
    failures = 0
    if sys.platform == "darwin":
        subprocess.Popen(["caffeinate", "-i", "-w", str(os.getpid())], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        while not stopping:
            try:
                if not published:
                    remote.publish_catalogue(); published = True
                outcome = feeder.step(entries)
                failures = 0
                if outcome == "all_shipped":
                    report("finished", coverage="all_listed_chapters_on_server")
                    return
                report("feeding", outcome=outcome)
                if outcome in ("buffer_full", "waiting_files"):
                    time.sleep(settings.get("poll_seconds", 60))
                else:
                    time.sleep(settings.get("chapter_pause_seconds", 0))
            except SourceAccessRequired as error:
                paused = time.time()
                report("waiting_normal_source_sign_in", error=str(error)[:200], instruction="Sign in in the pipeline browser window, then close it.")
                log("source_access_pause", error=str(error)[:200])
                if login is None:
                    login = subprocess.Popen(["node", str(HERE / "source.mjs"), "login", "--config", str(config_path)])
                marker = root / "source-access-updated.json"
                while not stopping and not (marker.exists() and marker.stat().st_mtime > paused):
                    if login.poll() not in (None, 0):
                        login = None
                        report("review_required", error="Sign-in window failed to open"); return
                    time.sleep(10)
                login = None
            except SourceChallenged as error:
                report("review_required", error=str(error)[:200], instruction="Do not automate past human verification. Import chapter files instead.")
                log("source_challenge_stop", error=str(error)[:200]); return
            except SourceRateLimited as error:
                report("source_rate_wait", retry_after_seconds=error.retry_after)
                time.sleep(error.retry_after)
            except RemoteUnavailable as error:
                report("waiting_vpn_or_backend", error=str(error))
                time.sleep(60)
            except Exception as error:
                failures += 1
                log("feeder_retry", attempt=failures, error=str(error)[:300])
                if "STORAGE_PAUSED" in str(error) or failures >= config.get("supervisor_retries", 4):
                    report("review_required", error=str(error)[:300]); return
                report("retry_wait", attempt=failures, error=str(error)[:300])
                time.sleep(min(600, failures * 120))
    except KeyboardInterrupt:
        report("stopped")
    finally:
        if login is not None and login.poll() is None:
            login.terminate()
        pipe.close(); lock.close()


if __name__ == "__main__":
    main()
