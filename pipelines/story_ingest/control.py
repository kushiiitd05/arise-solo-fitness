"""One-command start, stop and progress report for the private story pipeline."""
from __future__ import annotations
import argparse
import fcntl
import json
import os
from pathlib import Path
import shutil
import signal
import subprocess
import sys
import time

from state import Store, atomic_json

HERE = Path(__file__).resolve().parent


def read_json(path):
    try:
        return json.loads(Path(path).read_text())
    except (OSError, ValueError):
        return None


def running_supervisor(root):
    """Return the owning PID only while the corpus lock is really held."""
    path = Path(root) / "supervisor.lock"
    if not path.exists():
        return None
    with open(path, "r+") as handle:
        try:
            fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            text = handle.read().strip()
            return int(text) if text.isdigit() else None
        fcntl.flock(handle, fcntl.LOCK_UN)
    return None


def process_command(pid):
    return subprocess.run(["ps", "-o", "command=", "-p", str(pid)], capture_output=True, text=True).stdout.strip()


def stop(root, command_of=process_command, kill=os.kill):
    pid = running_supervisor(root)
    if pid is None:
        return None
    command = command_of(pid)
    if not any(name in command for name in ("supervise.py", "feeder.py")) or str(Path(root).resolve().name) not in command:
        raise RuntimeError("PID %d is not this corpus supervisor; not signalling it" % pid)
    kill(pid, signal.SIGTERM)
    return pid


def resume(root):
    """Tell a paused coordinator that the operator has restored normal source access."""
    atomic_json(Path(root) / "source-access-updated.json", {"updated_at": time.time(), "basis": "Operator resumed after restoring normal source access"})


def summarize(root):
    root = Path(root)
    catalogue = None
    complete = read_json(root / "catalog.json")
    progress = complete or read_json(root / "catalog-progress.json")
    if progress:
        releases = progress.get("releases")
        catalogue = {
            "complete": bool(progress.get("catalogue_complete")),
            "releases": progress.get("expected_release_count") if complete else len(releases or []),
            "expected": progress.get("expected_release_count") or progress.get("expected"),
        }
    chapters = []
    if (root / "checkpoints.sqlite").exists():
        store = Store(root)
        try:
            chapters = store.status()["chapters"]
        finally:
            store.close()
    return {
        "supervisor_running": running_supervisor(root) is not None,
        "supervisor": read_json(root / "supervisor.json"),
        "catalogue": catalogue,
        "pages_staged": sum(1 for _ in root.glob("chapters/*/pages/*.img")),
        "pages_analyzed": sum(row["completed_pages"] or 0 for row in chapters),
        "chapters_machine_complete": sum(row["status"] == "machine_complete" for row in chapters),
        "chapters_needing_review": [row["number"] for row in chapters if row["status"] == "review_required"],
        "last_run": (read_json(root / "status.json") or {}).get("run_state"),
        "corpus_bytes": sum(p.stat().st_size for p in root.rglob("*") if p.is_file() and not p.is_symlink()),
        "disk_free_bytes": shutil.disk_usage(root).free,
    }


def start(config_path, root):
    if running_supervisor(root) is not None:
        raise RuntimeError("A supervisor already owns this corpus")
    worker = "feeder.py" if json.loads(Path(config_path).read_text()).get("remote") else "supervise.py"
    with open(Path(root) / "supervisor.log", "a") as log:
        process = subprocess.Popen([sys.executable, str(HERE / worker), "--config", str(config_path)],
                                   stdin=subprocess.DEVNULL, stdout=log, stderr=log, start_new_session=True)
    atomic_json(Path(root) / "launch.json", {"supervisor_pid": process.pid, "started_at": time.time(), "data_root": str(root)})
    return process.pid


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["start", "stop", "status", "resume"])
    parser.add_argument("--config", required=True)
    args = parser.parse_args()
    config_path = Path(args.config).resolve()
    root = Path(json.loads(config_path.read_text())["data_root"]).resolve()
    if args.command == "start":
        print("started supervisor pid %d" % start(config_path, root))
    elif args.command == "stop":
        pid = stop(root)
        print("stop signal sent to %d" % pid if pid else "no supervisor running")
    elif args.command == "resume":
        resume(root); print("resume signalled")
    else:
        print(json.dumps(summarize(root), indent=2))


if __name__ == "__main__":
    main()
