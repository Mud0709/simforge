"""Experiment log: a record of *what was run*, not a cache of results.

Only validated inputs, solver settings, environment versions, summary metrics and (since
record v2) a SHA-256 fingerprint of the outputs are stored. Full time series are
deliberately not stored: every model is deterministic, so a run can be reproduced from its
inputs. Keeping the database small and the source of truth in the inputs is the
reproducibility contract.

Uses the standard-library ``sqlite3`` module directly: one table, no ORM needed yet.
"""

from __future__ import annotations

import json
import shutil
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import Any

from pydantic import Field, ValidationError

from simforge.core.reproducibility import canonical_json
from simforge.core.schemas import StrictModel

SCHEMA_VERSION = 3
#: Version of the record written by this code. v1 records (before roadmap 1.4) have no output
#: digest; they are kept as they were and read as record_version 1.
RECORD_VERSION = 2

_SCHEMA = """
CREATE TABLE schema_version (version INTEGER NOT NULL);
CREATE TABLE experiments (
    run_id         TEXT PRIMARY KEY,
    model_id       TEXT NOT NULL,
    model_version  TEXT NOT NULL,
    created_at     TEXT NOT NULL,
    input_hash     TEXT NOT NULL,
    inputs         TEXT NOT NULL,  -- canonical JSON
    summary        TEXT NOT NULL,  -- canonical JSON
    environment    TEXT NOT NULL,  -- canonical JSON
    record_version INTEGER NOT NULL DEFAULT 1,
    output_digest  TEXT,           -- NULL for v1 records
    replay_of      TEXT,           -- run_id of the run this one replayed, if any
    name           TEXT,           -- user label (never part of the scientific record)
    note           TEXT            -- user note (likewise)
);
CREATE INDEX idx_experiments_created ON experiments (created_at DESC);
CREATE INDEX idx_experiments_hash ON experiments (input_hash);
"""

# Each step only adds columns. Existing rows are never rewritten: the defaults make old rows
# read as records with no output digest, no replay link and no labels.
_MIGRATIONS: dict[int, tuple[str, ...]] = {
    1: (  # -> v2, roadmap 1.4: run record v2
        "ALTER TABLE experiments ADD COLUMN record_version INTEGER NOT NULL DEFAULT 1",
        "ALTER TABLE experiments ADD COLUMN output_digest TEXT",
        "ALTER TABLE experiments ADD COLUMN replay_of TEXT",
    ),
    2: (  # -> v3, roadmap 1.5: names and notes
        "ALTER TABLE experiments ADD COLUMN name TEXT",
        "ALTER TABLE experiments ADD COLUMN note TEXT",
    ),
}


class ExperimentRecord(StrictModel):
    run_id: str
    model_id: str
    model_version: str
    created_at: str
    input_hash: str
    inputs: dict[str, Any] = Field(description="Validated inputs exactly as used by the run.")
    summary: dict[str, Any] = Field(description="Headline metrics; series are not stored.")
    environment: dict[str, str]
    record_version: int = Field(
        default=1, description="1: before roadmap 1.4 (no output digest); 2: current."
    )
    output_digest: str | None = Field(
        default=None,
        description="SHA-256 of the canonical JSON of the full response without its run "
        "metadata. Equal digests mean every output value is bit-identical. None for v1.",
    )
    replay_of: str | None = Field(
        default=None, description="run_id of the run this record replayed, if it is a replay."
    )
    name: str | None = Field(default=None, description="User label; not part of the results.")
    note: str | None = Field(default=None, description="User note; not part of the results.")


def init_db(path: Path) -> None:
    """Create the experiment log, or bring an existing one up to the current schema.

    An older log is copied to ``<name>.v<N>.bak`` first, then migrated through every step to
    the current version in one transaction: either every step applies or none does. A log
    newer than this code is refused untouched.
    """
    path.parent.mkdir(parents=True, exist_ok=True)
    version = _schema_version(path)
    if version is None:
        with _transaction(path) as conn:
            for statement in _SCHEMA.split(";"):
                if statement.strip():
                    conn.execute(statement)
            conn.execute("INSERT INTO schema_version (version) VALUES (?)", (SCHEMA_VERSION,))
    elif version < SCHEMA_VERSION:
        backup = path.with_name(f"{path.name}.v{version}.bak")
        if not backup.exists():
            shutil.copy2(path, backup)
        with _transaction(path) as conn:
            for step in range(version, SCHEMA_VERSION):
                for statement in _MIGRATIONS[step]:
                    conn.execute(statement)
            conn.execute("UPDATE schema_version SET version = ?", (SCHEMA_VERSION,))
    elif version != SCHEMA_VERSION:
        raise RuntimeError(
            f"Database {path} has schema v{version}, but this SimForge reads up to "
            f"v{SCHEMA_VERSION}. Update SimForge, or move the file aside."
        )


def _schema_version(path: Path) -> int | None:
    """The log's schema version, or None if there is no log yet."""
    conn = sqlite3.connect(path)
    try:
        tables = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if "schema_version" not in tables:
            return None
        row = conn.execute("SELECT version FROM schema_version").fetchone()
        return None if row is None else int(row[0])
    finally:
        conn.close()


@contextmanager
def _transaction(path: Path) -> Iterator[sqlite3.Connection]:
    """A real transaction for schema changes too. (In its default mode, Python's sqlite3
    commits before an ALTER TABLE, so a failed migration could be left half done.)"""
    conn = sqlite3.connect(path, autocommit=False)
    try:
        yield conn
        conn.commit()
    except BaseException:
        conn.rollback()
        raise
    finally:
        conn.close()


@contextmanager
def _connect(path: Path) -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    try:
        with conn:  # commits on success, rolls back on exception
            yield conn
    finally:
        conn.close()


class ExperimentRepository:
    #: Whether a run given to ``add`` is kept here. If not, the caller must hand it back.
    keeps_runs = True

    def __init__(self, path: Path) -> None:
        self._path = path

    def add(self, record: ExperimentRecord) -> None:
        with _connect(self._path) as conn:
            conn.execute(
                "INSERT INTO experiments (run_id, model_id, model_version, created_at, "
                "input_hash, inputs, summary, environment, record_version, output_digest, "
                "replay_of, name, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    record.run_id,
                    record.model_id,
                    record.model_version,
                    record.created_at,
                    record.input_hash,
                    canonical_json(record.inputs),
                    canonical_json(record.summary),
                    canonical_json(record.environment),
                    record.record_version,
                    record.output_digest,
                    record.replay_of,
                    record.name,
                    record.note,
                ),
            )

    def set_labels(
        self, run_id: str, *, name: str | None, note: str | None
    ) -> ExperimentRecord | None:
        """Set a run's name and note (None clears). Only these two columns can change."""
        with _connect(self._path) as conn:
            cursor = conn.execute(
                "UPDATE experiments SET name = ?, note = ? WHERE run_id = ?",
                (name, note, run_id),
            )
        return self.get(run_id) if cursor.rowcount else None

    def delete(self, run_id: str) -> bool:
        """Remove one run for good, readable or not. False if there is no such run."""
        with _connect(self._path) as conn:
            cursor = conn.execute("DELETE FROM experiments WHERE run_id = ?", (run_id,))
        return cursor.rowcount > 0

    def get(self, run_id: str) -> ExperimentRecord | None:
        with _connect(self._path) as conn:
            row = conn.execute("SELECT * FROM experiments WHERE run_id = ?", (run_id,)).fetchone()
        return _to_record(row) if row else None

    def list(
        self,
        *,
        model_id: str | None = None,
        lab: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> list[ExperimentRecord]:
        """Newest first. ``lab`` keeps models whose id starts with ``<lab>.``."""
        query = "SELECT * FROM experiments"
        clauses: list[str] = []
        params: list[Any] = []
        if model_id is not None:
            clauses.append("model_id = ?")
            params.append(model_id)
        if lab is not None:
            clauses.append("substr(model_id, 1, ?) = ?")
            params += [len(lab) + 1, f"{lab}."]
        if clauses:
            query += " WHERE " + " AND ".join(clauses)
        query += " ORDER BY created_at DESC, rowid DESC LIMIT ? OFFSET ?"
        with _connect(self._path) as conn:
            rows = conn.execute(query, (*params, limit, offset)).fetchall()
        # A damaged row stays on the page as a placeholder, so pages keep their size and
        # offsets stay in step; by run_id it is refused (UnreadableRecordError).
        records = []
        for row in rows:
            try:
                records.append(_to_record(row))
            except UnreadableRecordError:
                records.append(_placeholder(row))
        return records


class BrowserKeptRuns(ExperimentRepository):
    """The log of a server that stores no runs: always empty, and it never opens a file."""

    keeps_runs = False

    def __init__(self) -> None:
        super().__init__(Path())

    def add(self, record: ExperimentRecord) -> None:
        pass

    def set_labels(
        self, run_id: str, *, name: str | None, note: str | None
    ) -> ExperimentRecord | None:
        return None

    def delete(self, run_id: str) -> bool:
        return False

    def get(self, run_id: str) -> ExperimentRecord | None:
        return None

    def list(
        self,
        *,
        model_id: str | None = None,
        lab: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> list[ExperimentRecord]:
        return []


class UnreadableRecordError(ValueError):
    """A stored row that is not a valid record: JSON that does not parse, a non-finite number
    (the app never stores one), or a field of the wrong shape. Only a database edited outside
    SimForge can hold one."""

    def __init__(self, run_id: str, reason: str) -> None:
        super().__init__(f"the stored run {run_id!r} cannot be read: {reason}")
        self.run_id = run_id


def _reject_constant(name: str) -> Any:
    raise ValueError(f"it holds the non-finite number {name}")


def _load(text: str) -> Any:
    return json.loads(text, parse_constant=_reject_constant)


UNREADABLE_NOTE = (
    "This run's saved data cannot be read: it was changed outside SimForge, so it cannot be "
    "shown, exported or rerun."
)


def _placeholder(row: sqlite3.Row) -> ExperimentRecord:
    """A list entry for a damaged row: its identity columns, empty data and a note saying so."""

    def text(key: str) -> str:
        value = row[key]
        return value if isinstance(value, str) else "?"

    return ExperimentRecord(
        run_id=text("run_id"),
        model_id=text("model_id"),
        model_version=text("model_version"),
        created_at=text("created_at"),
        input_hash=text("input_hash"),
        inputs={},
        summary={},
        environment={},
        record_version=2,
        note=UNREADABLE_NOTE,
    )


def _to_record(row: sqlite3.Row) -> ExperimentRecord:
    try:
        return ExperimentRecord(
            run_id=row["run_id"],
            model_id=row["model_id"],
            model_version=row["model_version"],
            created_at=row["created_at"],
            input_hash=row["input_hash"],
            inputs=_load(row["inputs"]),
            summary=_load(row["summary"]),
            environment=_load(row["environment"]),
            record_version=row["record_version"],
            output_digest=row["output_digest"],
            replay_of=row["replay_of"],
            name=row["name"],
            note=row["note"],
        )
    except ValidationError as exc:
        raise UnreadableRecordError(row["run_id"], "a field has the wrong shape") from exc
    except (ValueError, TypeError, RecursionError) as exc:
        raise UnreadableRecordError(row["run_id"], str(exc) or type(exc).__name__) from exc
