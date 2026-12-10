import json
import sqlite3
import uuid
from contextlib import closing
from datetime import datetime, timezone
from typing import Any

from app.db import get_conn


def _utc_now() -> str:
    """Return the current UTC time as an ISO 8601 string."""
    return datetime.now(timezone.utc).isoformat()


def write_audit(
    incident_id: str,
    event_type: str,
    actor: str,
    before: Any,
    after: Any,
    *,
    conn: sqlite3.Connection | None = None,
) -> dict[str, Any]:
    """Write an audit record, optionally within a caller's transaction."""
    audit_id = str(uuid.uuid4())
    created_at = _utc_now()
    before_json = json.dumps(before, ensure_ascii=False)
    after_json = json.dumps(after, ensure_ascii=False)
    values = (audit_id, incident_id, event_type, actor, before_json, after_json, created_at)

    if conn is not None:
        conn.execute(
            """
            INSERT INTO audit_log
                (id, incident_id, event_type, actor, before_json, after_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            values,
        )
    else:
        with closing(get_conn()) as connection, connection:
            connection.execute(
                """
                INSERT INTO audit_log
                    (id, incident_id, event_type, actor, before_json, after_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                values,
            )

    return {
        "id": audit_id,
        "incident_id": incident_id,
        "event_type": event_type,
        "actor": actor,
        "before": before,
        "after": after,
        "created_at": created_at,
    }
