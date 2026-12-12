import sqlite3
from contextlib import closing
from pathlib import Path
from typing import Any

from app.config import DB_PATH


def get_conn() -> sqlite3.Connection:
    """Open a row-aware connection to the configured SQLite database."""
    database_path = Path(DB_PATH).expanduser()
    if str(database_path) != ":memory:":
        database_path.parent.mkdir(parents=True, exist_ok=True)

    connection = sqlite3.connect(str(database_path))
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def row_to_dict(row: sqlite3.Row | None) -> dict[str, Any] | None:
    """Convert a SQLite row to a dictionary."""
    return dict(row) if row is not None else None


def init_db() -> None:
    """Create all application tables when they do not already exist."""
    with closing(get_conn()) as connection, connection:
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS incidents (
                id TEXT PRIMARY KEY,
                report_text TEXT NOT NULL,
                scenario_id TEXT,
                status TEXT NOT NULL CHECK (
                    status IN ('new', 'triaged', 'approved', 'rejected', 'planned')
                ),
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS triage_suggestions (
                id TEXT PRIMARY KEY,
                incident_id TEXT NOT NULL REFERENCES incidents(id),
                raw_json TEXT NOT NULL,
                parsed_json TEXT NOT NULL,
                uncertain_fields_json TEXT NOT NULL,
                processing_ms INTEGER NOT NULL,
                used_cache INTEGER NOT NULL,
                retries INTEGER NOT NULL,
                error TEXT,
                source_mode TEXT NOT NULL DEFAULT 'agnes_live',
                tokens_used INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS reviews (
                id TEXT PRIMARY KEY,
                incident_id TEXT NOT NULL REFERENCES incidents(id),
                action TEXT NOT NULL CHECK (action IN ('approve', 'revise', 'reject')),
                final_triage_json TEXT,
                note TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS route_plans (
                id TEXT PRIMARY KEY,
                incident_id TEXT NOT NULL REFERENCES incidents(id),
                unit_id TEXT,
                closure_aware_json TEXT NOT NULL,
                baseline_json TEXT NOT NULL,
                assumptions_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS audit_log (
                id TEXT PRIMARY KEY,
                incident_id TEXT NOT NULL REFERENCES incidents(id),
                event_type TEXT NOT NULL,
                actor TEXT NOT NULL,
                before_json TEXT,
                after_json TEXT,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS evaluation_runs (
                id TEXT PRIMARY KEY,
                results_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            """
        )
        suggestion_columns = {
            row["name"]
            for row in connection.execute("PRAGMA table_info(triage_suggestions)")
        }
        if "source_mode" not in suggestion_columns:
            connection.execute(
                "ALTER TABLE triage_suggestions ADD COLUMN source_mode TEXT NOT NULL DEFAULT 'agnes_live'"
            )
            connection.execute(
                "UPDATE triage_suggestions SET source_mode = 'cached_demo' WHERE used_cache = 1"
            )
        if "tokens_used" not in suggestion_columns:
            connection.execute(
                "ALTER TABLE triage_suggestions ADD COLUMN tokens_used INTEGER NOT NULL DEFAULT 0"
            )
