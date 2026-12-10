import json
from contextlib import closing
from typing import Any

from fastapi import APIRouter, HTTPException

from app.db import get_conn, row_to_dict
from app.schemas import AuditEntry

router = APIRouter()


@router.get("/incidents/{incident_id}/audit", response_model=list[AuditEntry])
def get_incident_audit(incident_id: str) -> list[dict[str, Any]]:
    """Return audit entries for an incident in chronological order."""
    with closing(get_conn()) as connection:
        if connection.execute(
            "SELECT 1 FROM incidents WHERE id = ?", (incident_id,)
        ).fetchone() is None:
            raise HTTPException(status_code=404, detail="Incident not found.")
        rows = connection.execute(
            """
            SELECT * FROM audit_log
            WHERE incident_id = ?
            ORDER BY created_at ASC, rowid ASC
            """,
            (incident_id,),
        ).fetchall()

    entries = [row_to_dict(row) or {} for row in rows]
    return [
        {
            "id": entry["id"],
            "incident_id": entry["incident_id"],
            "event_type": entry["event_type"],
            "actor": entry["actor"],
            "before": (
                json.loads(entry["before_json"])
                if entry["before_json"] is not None
                else None
            ),
            "after": (
                json.loads(entry["after_json"])
                if entry["after_json"] is not None
                else None
            ),
            "created_at": entry["created_at"],
        }
        for entry in entries
    ]
