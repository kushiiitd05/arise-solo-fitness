"""Durable stage ledger. Outputs are committed before a stage can be marked done."""
from __future__ import annotations
import contextlib
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import time
import uuid


def fingerprint(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def file_hash(path):
    h = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def atomic_json(path, value):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_name(path.name + ".part-%d" % os.getpid())
    with temp.open("w", encoding="utf-8") as handle:
        json.dump(value, handle, ensure_ascii=False, indent=2, allow_nan=False)
        handle.flush()
        os.fsync(handle.fileno())
    os.replace(temp, path)
    directory = os.open(str(path.parent), os.O_RDONLY)
    try:
        os.fsync(directory)
    finally:
        os.close(directory)


class DeferredStage(RuntimeError):
    pass


class Store:
    def __init__(self, root):
        self.root = Path(root).resolve()
        self.root.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(self.root / "checkpoints.sqlite", timeout=30, isolation_level=None)
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.execute("PRAGMA busy_timeout=30000")
        self.db.execute("""CREATE TABLE IF NOT EXISTS stages(
            job_key TEXT NOT NULL, fingerprint TEXT NOT NULL, status TEXT NOT NULL,
            attempts INTEGER NOT NULL DEFAULT 0, lease_until REAL DEFAULT 0,
            retry_after REAL DEFAULT 0, output TEXT, output_hash TEXT, error TEXT,
            updated REAL NOT NULL, PRIMARY KEY(job_key,fingerprint))""")
        columns = {row[1] for row in self.db.execute("PRAGMA table_info(stages)")}
        if "lease_token" not in columns:
            self.db.execute("ALTER TABLE stages ADD COLUMN lease_token TEXT")
        self.db.execute("""CREATE TABLE IF NOT EXISTS chapters(
            chapter_key TEXT PRIMARY KEY, number TEXT NOT NULL, status TEXT NOT NULL,
            completed_pages INTEGER NOT NULL DEFAULT 0, total_pages INTEGER,
            error TEXT, updated REAL NOT NULL)""")

        self.db.execute("""CREATE TABLE IF NOT EXISTS vectors(
            vector_key TEXT PRIMARY KEY, evidence_id TEXT NOT NULL, kind TEXT NOT NULL,
            model TEXT NOT NULL, revision TEXT NOT NULL, chapter_number REAL NOT NULL,
            page_number INTEGER NOT NULL, region_number INTEGER NOT NULL,
            dimension INTEGER NOT NULL, vector BLOB NOT NULL, name_hint TEXT)""")

    @contextlib.contextmanager
    def transaction(self):
        self.db.execute("BEGIN IMMEDIATE")
        try:
            yield
        except BaseException:
            self.db.execute("ROLLBACK")
            raise
        else:
            self.db.execute("COMMIT")

    def cached(self, job_key, digest):
        row = self.db.execute("SELECT * FROM stages WHERE job_key=? AND fingerprint=?", (job_key, digest)).fetchone()
        if row and row["status"] == "done" and row["output"]:
            path = (self.root / row["output"]).resolve()
            try: path.relative_to(self.root)
            except ValueError: return None
            if path.is_file() and file_hash(path) == row["output_hash"]:
                return json.loads(path.read_text())
        return None

    def claim(self, job_key, digest, attempts=4, lease_seconds=900):
        now = time.time()
        token = uuid.uuid4().hex
        with self.transaction():
            row = self.db.execute("SELECT * FROM stages WHERE job_key=? AND fingerprint=?", (job_key, digest)).fetchone()
            if row and row["status"] == "running" and row["lease_until"] > now:
                raise DeferredStage("Stage is already leased")
            if row and row["retry_after"] > now:
                raise DeferredStage("Stage is waiting for retry backoff")
            count = row["attempts"] if row else 0
            # A corrupted committed output is recoverable even after earlier retries.
            if row and row["status"] == "done":
                count = 0
            if count >= attempts:
                raise DeferredStage("Stage exhausted its bounded retry budget; review required")
            self.db.execute("""INSERT INTO stages(job_key,fingerprint,status,attempts,lease_until,updated,lease_token)
                VALUES(?,?,'running',?,?,?,?) ON CONFLICT(job_key,fingerprint) DO UPDATE SET
                status='running',attempts=?,lease_until=?,updated=?,error=NULL,lease_token=excluded.lease_token""",
                (job_key, digest, count + 1, now + lease_seconds, now, token, count + 1, now + lease_seconds, now))
        return token

    def release_orphans(self):
        """Only call while holding the corpus runner lock: any 'running' stage then has no live owner.
        The interrupted attempt is not counted against the retry budget."""
        cursor = self.db.execute("UPDATE stages SET status='retryable',lease_until=0,lease_token=NULL,attempts=MAX(attempts-1,0),updated=? WHERE status='running'", (time.time(),))
        return cursor.rowcount

    def finish(self, job_key, digest, output, value, *, lease_token):
        output = Path(output).resolve()
        relative = str(output.relative_to(self.root))
        with self.transaction():
            row = self.db.execute("SELECT status,lease_token,lease_until FROM stages WHERE job_key=? AND fingerprint=?", (job_key, digest)).fetchone()
            if not row or row["status"] != "running" or row["lease_token"] != lease_token or row["lease_until"] <= time.time():
                raise DeferredStage("Stale stage lease cannot commit output")
            atomic_json(output, value)
            self.db.execute("""UPDATE stages SET status='done',output=?,output_hash=?,lease_until=0,
                retry_after=0,error=NULL,updated=? WHERE job_key=? AND fingerprint=? AND lease_token=?""",
                (relative, file_hash(output), time.time(), job_key, digest, lease_token))

    def fail(self, job_key, digest, error, delay, *, lease_token):
        self.db.execute("""UPDATE stages SET status='retryable',lease_until=0,retry_after=?,error=?,updated=?
            WHERE job_key=? AND fingerprint=? AND lease_token=? AND status='running'""", (time.time() + delay, str(error)[:500], time.time(), job_key, digest, lease_token))

    def chapter(self, key, number, status, completed=0, total=None, error=None):
        self.db.execute("""INSERT INTO chapters VALUES(?,?,?,?,?,?,?) ON CONFLICT(chapter_key) DO UPDATE SET
            status=excluded.status,completed_pages=excluded.completed_pages,total_pages=excluded.total_pages,
            error=excluded.error,updated=excluded.updated""", (key, str(number), status, completed, total, str(error)[:500] if error else None, time.time()))

    def register_vector(self, vector_key, evidence_id, kind, model, revision, chapter_number, page_number, region_number, vector, name_hint=None):
        import numpy as np
        array = np.asarray(vector, dtype=np.float32)
        if array.ndim != 1 or not array.size or not np.isfinite(array).all():
            raise ValueError("Invalid retrieval vector")
        norm = float(np.linalg.norm(array.astype(np.float64)))
        if not norm or not np.isfinite(norm): raise ValueError("Invalid retrieval vector norm")
        array = (array.astype(np.float64) / norm).astype(np.float32)
        revision = revision or "unknown"
        with self.transaction():
            rows = self.db.execute("""SELECT vector_key,evidence_id,vector,name_hint FROM vectors
                WHERE kind=? AND model=? AND revision=? AND dimension=? AND vector_key<>?
                AND (chapter_number<? OR (chapter_number=? AND page_number<?)
                OR (chapter_number=? AND page_number=? AND region_number<=?))
                ORDER BY chapter_number DESC,page_number DESC,region_number DESC LIMIT 512""",
                (kind, model, revision, array.size, vector_key, chapter_number, chapter_number, page_number, chapter_number, page_number, region_number)).fetchall()
            candidates = []
            if rows:
                matrix = np.stack([np.frombuffer(row["vector"], dtype=np.float32) for row in rows])
                scores = matrix @ array
                for index in np.argsort(-scores)[:3]:
                    row = rows[int(index)]
                    candidates.append({"evidence_id": row["evidence_id"], "vector_key": row["vector_key"], "similarity": float(scores[index]), "name_hint": row["name_hint"], "identity_verified": False})
            self.db.execute("""INSERT INTO vectors VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(vector_key) DO UPDATE SET
                model=excluded.model,revision=excluded.revision,dimension=excluded.dimension,vector=excluded.vector,name_hint=excluded.name_hint""",
                (vector_key, evidence_id, kind, model, revision, float(chapter_number), int(page_number), int(region_number), int(array.size), array.tobytes(), name_hint))
        return candidates

    def status(self):
        return {"chapters": [dict(row) for row in self.db.execute("SELECT * FROM chapters ORDER BY CAST(number AS REAL)")],
                "stages": [dict(row) for row in self.db.execute("SELECT status,COUNT(*) AS count FROM stages GROUP BY status")]}

    def close(self):
        self.db.execute("PRAGMA wal_checkpoint(TRUNCATE)")
        self.db.close()
