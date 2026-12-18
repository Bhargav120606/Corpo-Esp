"""SQLite persistence for Mystery Spy: sessions, mails, interview transcripts, outcomes, eval and model runs.

Design rules
- One shared connection guarded by a lock (``check_same_thread=False``), WAL mode for files, so FastAPI threads are safe.
- Hot-path writes (transcripts) go through a background queue: replying never waits on disk.
- Culprit, roles and stances live here server-side only. ``public_history`` never exposes them for unfinished sessions.
- ``GAME_DB_PATH``: file path (default ``data/runtime/game.db``), ``:memory:`` for tests, ``off`` to disable persistence.
"""

from __future__ import annotations

import json
import os
import queue
import sqlite3
import threading
import time
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Sequence

DEFAULT_PATH = "data/runtime/game.db"
SCHEMA_VERSION = 2

_SCHEMA = """
CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  case_id TEXT NOT NULL,
  data_key TEXT NOT NULL,
  seed INTEGER NOT NULL,
  culprit_arg TEXT,
  decoy_args TEXT,
  culprit_id TEXT NOT NULL,
  decoy_ids TEXT NOT NULL,
  stances TEXT NOT NULL,
  method TEXT NOT NULL,
  difficulty REAL,
  created_at REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_key ON sessions(data_key, id);
CREATE TABLE IF NOT EXISTS mails (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  event_id TEXT NOT NULL,
  employee_id TEXT NOT NULL,
  role TEXT NOT NULL,
  ts TEXT NOT NULL,
  direction TEXT, from_address TEXT, to_address TEXT, subject TEXT, body TEXT,
  attachment TEXT, spf TEXT, dkim TEXT, display_name TEXT, reply_to TEXT, link_text TEXT, link_url TEXT, attachment_kb TEXT,
  risk REAL, verdict TEXT, signals TEXT
);
CREATE INDEX IF NOT EXISTS idx_mails_session ON mails(session_id);
CREATE TABLE IF NOT EXISTS transcripts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER,
  case_id TEXT NOT NULL,
  employee_id TEXT NOT NULL,
  turn INTEGER NOT NULL,
  question TEXT, answer TEXT, mood TEXT, source TEXT,
  intent TEXT, intent_conf REAL, latency_ms REAL, pressure INTEGER, caught INTEGER,
  created_at REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_transcripts_session ON transcripts(session_id, employee_id, turn);
CREATE TABLE IF NOT EXISTS outcomes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER REFERENCES sessions(id) ON DELETE CASCADE,
  accused TEXT, correct INTEGER, score INTEGER, outcome TEXT, interviewed INTEGER, created_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS eval_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, tier TEXT NOT NULL, passed INTEGER, metrics TEXT NOT NULL, created_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS model_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, version TEXT, metrics TEXT NOT NULL, path TEXT, created_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS phrases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role TEXT NOT NULL, cover TEXT NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL,
  validated INTEGER NOT NULL DEFAULT 1,
  UNIQUE(role, cover, kind, text)
);
CREATE INDEX IF NOT EXISTS idx_phrases_lookup ON phrases(role, cover, kind);
CREATE TABLE IF NOT EXISTS difficulty_samples (
  id INTEGER PRIMARY KEY AUTOINCREMENT, features TEXT NOT NULL, difficulty REAL NOT NULL, created_at REAL NOT NULL
);
"""


def _dump(obj: Any) -> str:
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), default=str)


class Store:
    """Thread-safe SQLite store with an async write queue for transcripts."""

    def __init__(self, path: str) -> None:
        self.path = path
        self.enabled = path.lower() != "off"
        self._lock = threading.RLock()
        self._active: Dict[str, int] = {}          # case_id -> session pk
        self._turns: Dict[tuple, int] = {}
        self._q: "queue.Queue[Optional[tuple]]" = queue.Queue()
        self._worker: Optional[threading.Thread] = None
        self._db: Optional[sqlite3.Connection] = None
        if self.enabled:
            if path != ":memory:":
                Path(path).parent.mkdir(parents=True, exist_ok=True)
            self._db = sqlite3.connect(path, check_same_thread=False)
            self._db.row_factory = sqlite3.Row
            if path != ":memory:":
                self._db.execute("PRAGMA journal_mode=WAL")
                self._db.execute("PRAGMA synchronous=NORMAL")
            self._db.execute("PRAGMA foreign_keys=ON")
            self._migrate()

    # ---- infrastructure -------------------------------------------------
    def _migrate(self) -> None:
        with self._lock:
            ver = self._db.execute("PRAGMA user_version").fetchone()[0]
            if ver < SCHEMA_VERSION:
                self._db.executescript(_SCHEMA)
                if ver == 1:      # v1 -> v2: full mail headers so stored mails can be shown exactly as the player saw them
                    for col in ("display_name", "reply_to", "link_text", "link_url", "attachment_kb"):
                        try:
                            self._db.execute(f"ALTER TABLE mails ADD COLUMN {col} TEXT")
                        except sqlite3.OperationalError:
                            pass
                self._db.execute(f"PRAGMA user_version={SCHEMA_VERSION}")
                self._db.commit()

    def _start_worker(self) -> None:
        if self._worker is None or not self._worker.is_alive():
            self._worker = threading.Thread(target=self._drain, name="store-writer", daemon=True)
            self._worker.start()

    def _drain(self) -> None:
        while True:
            item = self._q.get()
            batch = [item]
            while len(batch) < 64:
                try:
                    batch.append(self._q.get_nowait())
                except queue.Empty:
                    break
            with self._lock:
                for it in batch:
                    if it is not None:
                        self._db.execute(it[0], it[1])
                self._db.commit()
            for _ in batch:
                self._q.task_done()

    def _async(self, sql: str, params: tuple) -> None:
        if not self.enabled:
            return
        self._start_worker()
        self._q.put((sql, params))

    def flush(self) -> None:
        """Block until queued writes are committed (tests, shutdown, reads that must see fresh rows)."""
        if self.enabled and self._worker is not None:
            self._q.join()

    def _exec(self, sql: str, params: Sequence[Any] = ()) -> int:
        with self._lock:
            cur = self._db.execute(sql, tuple(params))
            self._db.commit()
            return cur.lastrowid or 0

    def _all(self, sql: str, params: Sequence[Any] = ()) -> List[Dict[str, Any]]:
        self.flush()
        with self._lock:
            return [dict(r) for r in self._db.execute(sql, tuple(params)).fetchall()]

    def close(self) -> None:
        if self.enabled and self._db is not None:
            self.flush()
            with self._lock:
                self._db.close()
                self._db = None
            self.enabled = False

    # ---- sessions -------------------------------------------------------
    def save_session(
        self, *, case_id: str, data_key: str, seed: int, culprit_arg: Optional[str], decoy_args: Optional[Sequence[str]],
        culprit_id: str, decoy_ids: Sequence[str], stances: Dict[str, str], method: Dict[str, str], difficulty: Optional[float] = None,
    ) -> int:
        if not self.enabled:
            return 0
        pk = self._exec(
            "INSERT INTO sessions(case_id,data_key,seed,culprit_arg,decoy_args,culprit_id,decoy_ids,stances,method,difficulty,created_at)"
            " VALUES(?,?,?,?,?,?,?,?,?,?,?)",
            (case_id, data_key, int(seed), culprit_arg, _dump(list(decoy_args)) if decoy_args else None, culprit_id,
             _dump(list(decoy_ids)), _dump(stances), _dump(method), difficulty, time.time()),
        )
        self._active[case_id] = pk
        return pk

    def latest_session(self, data_key: str, case_id: str = "CASE-MYSTERY") -> Optional[Dict[str, Any]]:
        if not self.enabled:
            return None
        rows = self._all("SELECT * FROM sessions WHERE data_key=? AND case_id=? ORDER BY id DESC LIMIT 1", (data_key, case_id))
        if not rows:
            return None
        r = rows[0]
        r["decoy_args"] = json.loads(r["decoy_args"]) if r["decoy_args"] else None
        r["decoy_ids"] = json.loads(r["decoy_ids"])
        r["stances"] = json.loads(r["stances"])
        r["method"] = json.loads(r["method"])
        self._active[case_id] = r["id"]
        return r

    def active_session(self, case_id: str = "CASE-MYSTERY") -> Optional[int]:
        return self._active.get(case_id)

    # ---- mails ----------------------------------------------------------
    def save_mails(self, session_pk: int, records: Iterable[Dict[str, Any]], roles: Dict[str, str], scores: Optional[Dict[str, Dict[str, Any]]] = None) -> None:
        if not self.enabled or not session_pk:
            return
        scores = scores or {}
        with self._lock:
            self._db.execute("DELETE FROM mails WHERE session_id=?", (session_pk,))
            for r in records:
                sc = scores.get(r["event_id"], {})
                self._db.execute(
                    "INSERT INTO mails(session_id,event_id,employee_id,role,ts,direction,from_address,to_address,subject,body,attachment,spf,dkim,"
                    "display_name,reply_to,link_text,link_url,attachment_kb,risk,verdict,signals) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (session_pk, r["event_id"], r["employee_id"], roles.get(r["event_id"], ""), r["timestamp"], r["direction"], r["from_address"],
                     r["to_address"], r["subject"], r["body_snippet"], r["attachment_name"], r["spf"], r["dkim"], r["display_name"], r["reply_to"],
                     r["link_text"], r["link_url"], str(r["attachment_size_kb"]), sc.get("risk"), sc.get("verdict"),
                     _dump(sc.get("signals", []))),
                )
            self._db.commit()

    def update_mail_scores(self, session_pk: int, scores: Dict[str, Dict[str, Any]]) -> None:
        if not self.enabled or not session_pk:
            return
        with self._lock:
            for eid, sc in scores.items():
                self._db.execute("UPDATE mails SET risk=?, verdict=?, signals=? WHERE session_id=? AND event_id=?",
                                 (sc.get("risk"), sc.get("verdict"), _dump(sc.get("signals", [])), session_pk, eid))
            self._db.commit()

    def mails(self, session_pk: int) -> List[Dict[str, Any]]:
        return self._all("SELECT * FROM mails WHERE session_id=? ORDER BY ts, event_id", (session_pk,)) if self.enabled else []

    def all_mail_texts(self, limit: int = 5000) -> List[Dict[str, Any]]:
        """Labelled training material for the neural models: role + subject + body."""
        if not self.enabled:
            return []
        return self._all("SELECT role, subject, body FROM mails ORDER BY id DESC LIMIT ?", (limit,))

    # ---- transcripts (async) --------------------------------------------
    def log_transcript(self, case_id: str, employee_id: str, question: str, answer: str, mood: str = "", source: str = "",
                       intent: str = "", intent_conf: float = 0.0, latency_ms: float = 0.0, pressure: int = 0, caught: bool = False) -> None:
        if not self.enabled:
            return
        key = (case_id, self._active.get(case_id), employee_id)
        turn = self._turns.get(key, 0) + 1
        self._turns[key] = turn
        self._async(
            "INSERT INTO transcripts(session_id,case_id,employee_id,turn,question,answer,mood,source,intent,intent_conf,latency_ms,pressure,caught,created_at)"
            " VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (self._active.get(case_id), case_id, employee_id, turn, question[:500], answer[:1500], mood, source, intent, float(intent_conf),
             float(latency_ms), int(pressure), int(bool(caught)), time.time()),
        )

    def transcripts(self, session_pk: int, employee_id: str = "") -> List[Dict[str, Any]]:
        if not self.enabled:
            return []
        if employee_id:
            return self._all("SELECT * FROM transcripts WHERE session_id=? AND employee_id=? ORDER BY turn", (session_pk, employee_id))
        return self._all("SELECT * FROM transcripts WHERE session_id=? ORDER BY employee_id, turn", (session_pk,))

    # ---- outcomes -------------------------------------------------------
    def save_outcome(self, session_pk: Optional[int], accused: str, correct: bool, score: int, outcome: str, interviewed: bool) -> None:
        if not self.enabled:
            return
        self._exec("INSERT INTO outcomes(session_id,accused,correct,score,outcome,interviewed,created_at) VALUES(?,?,?,?,?,?,?)",
                   (session_pk, accused, int(correct), int(score), outcome, int(interviewed), time.time()))

    def recent_win_rate(self, n: int = 5) -> Optional[float]:
        if not self.enabled:
            return None
        rows = self._all("SELECT correct FROM outcomes ORDER BY id DESC LIMIT ?", (n,))
        return sum(r["correct"] for r in rows) / len(rows) if rows else None

    def public_history(self, limit: int = 20) -> List[Dict[str, Any]]:
        """Seed, start time and outcome only. Culprit and decoys are revealed only after the case has an outcome."""
        if not self.enabled:
            return []
        rows = self._all(
            "SELECT s.id, s.seed, s.created_at, s.difficulty, s.culprit_id, o.outcome, o.score, o.correct FROM sessions s "
            "LEFT JOIN outcomes o ON o.id = (SELECT MAX(id) FROM outcomes WHERE session_id = s.id) "
            "WHERE s.case_id='CASE-MYSTERY' ORDER BY s.id DESC LIMIT ?", (limit,))
        out = []
        for r in rows:
            item = {"session": r["id"], "seed": r["seed"], "started_at": r["created_at"], "difficulty": r["difficulty"],
                    "outcome": r["outcome"] or "in_progress", "score": r["score"]}
            if r["outcome"]:
                item["spy"] = r["culprit_id"]
            out.append(item)
        return out

    # ---- eval / model bookkeeping ----------------------------------------
    def save_eval_run(self, tier: str, metrics: Dict[str, Any], passed: bool) -> None:
        if self.enabled:
            self._exec("INSERT INTO eval_runs(tier,passed,metrics,created_at) VALUES(?,?,?,?)", (tier, int(bool(passed)), _dump(metrics), time.time()))

    def save_model_run(self, name: str, version: str, metrics: Dict[str, Any], path: str = "") -> None:
        if self.enabled:
            self._exec("INSERT INTO model_runs(name,version,metrics,path,created_at) VALUES(?,?,?,?,?)", (name, version, _dump(metrics), path, time.time()))

    def eval_runs(self, tier: str = "", limit: int = 20) -> List[Dict[str, Any]]:
        if not self.enabled:
            return []
        if tier:
            return self._all("SELECT * FROM eval_runs WHERE tier=? ORDER BY id DESC LIMIT ?", (tier, limit))
        return self._all("SELECT * FROM eval_runs ORDER BY id DESC LIMIT ?", (limit,))

    # ---- phrase pool (neural mail generator output) ------------------------
    def add_phrases(self, rows: Iterable[tuple]) -> int:
        """rows: (role, cover, kind, text). Duplicates are ignored."""
        if not self.enabled:
            return 0
        n = 0
        with self._lock:
            for role, cover, kind, text in rows:
                cur = self._db.execute("INSERT OR IGNORE INTO phrases(role,cover,kind,text) VALUES(?,?,?,?)", (role, cover, kind, text))
                n += cur.rowcount
            self._db.commit()
        return n

    def get_phrases(self, role: str, cover: str, kind: str) -> List[str]:
        if not self.enabled:
            return []
        rows = self._all("SELECT text FROM phrases WHERE role=? AND cover=? AND kind=? AND validated=1 ORDER BY id", (role, cover, kind))
        return [r["text"] for r in rows]

    def phrase_count(self) -> int:
        return self._all("SELECT COUNT(*) AS n FROM phrases")[0]["n"] if self.enabled else 0

    # ---- difficulty samples ----------------------------------------------
    def add_difficulty_samples(self, rows: Iterable[tuple]) -> None:
        """rows: (features_dict, difficulty)."""
        if not self.enabled:
            return
        with self._lock:
            for feats, d in rows:
                self._db.execute("INSERT INTO difficulty_samples(features,difficulty,created_at) VALUES(?,?,?)", (_dump(feats), float(d), time.time()))
            self._db.commit()

    def difficulty_samples(self) -> List[tuple]:
        if not self.enabled:
            return []
        return [(json.loads(r["features"]), r["difficulty"]) for r in self._all("SELECT features, difficulty FROM difficulty_samples")]


_STORE: Optional[Store] = None
_STORE_KEY: Optional[str] = None
_GLOCK = threading.Lock()


def get_store() -> Store:
    """Process-wide store; recreated if ``GAME_DB_PATH`` changes (tests)."""
    global _STORE, _STORE_KEY
    path = os.environ.get("GAME_DB_PATH", DEFAULT_PATH).strip() or DEFAULT_PATH
    with _GLOCK:
        if _STORE is None or _STORE_KEY != path:
            if _STORE is not None:
                _STORE.close()
            _STORE, _STORE_KEY = Store(path), path
        return _STORE


def reset_store() -> None:
    global _STORE, _STORE_KEY
    with _GLOCK:
        if _STORE is not None:
            _STORE.close()
        _STORE, _STORE_KEY = None, None
