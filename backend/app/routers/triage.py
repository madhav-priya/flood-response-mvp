import json
import uuid
from contextlib import closing
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, HTTPException

from app.db import get_conn, row_to_dict
from app.services.agnes_client import run_triage
from app.services.audit_log import write_audit
from app.services.triage_validator import validate_triage

router = APIRouter()


def _utc_now() -> str:
    """Return the current UTC time as an ISO 8601 string."""
    return datetime.now(timezone.utc).isoformat()


@router.post("/incidents/{incident_id}/triage")
def triage_incident(incident_id: str) -> dict[str, Any]:
    """Request and persist an original Agnes triage suggestion."""
    with closing(get_conn()) as connection:
        incident = row_to_dict(
            connection.execute(
                "SELECT * FROM incidents WHERE id = ?", (incident_id,)
            ).fetchone()
        )
        if incident is None:
            raise HTTPException(status_code=404, detail="Incident not found.")
        if incident["status"] != "new":
            raise HTTPException(
                status_code=409,
                detail=f"Incident must be new before triage; current status is {incident['status']}.",
            )

    raw_output, meta = run_triage(incident_id, incident["report_text"])
    parsed = validate_triage(raw_output)
    parsed_json = parsed.model_dump(mode="json")
    suggestion = {
        "id": str(uuid.uuid4()),
        "incident_id": incident_id,
        "raw_json": json.dumps(raw_output, ensure_ascii=False),
        "parsed_json": json.dumps(parsed_json, ensure_ascii=False),
        "uncertain_fields_json": json.dumps(parsed.uncertain_fields),
        "processing_ms": max(0, int(meta.get("processing_ms", 0))),
        "used_cache": int(bool(meta.get("used_cache", False))),
        "retries": max(0, int(meta.get("retries", 0))),
        "source_mode": meta["source_mode"],
        "tokens_used": max(0, int(meta.get("tokens_used", 0))),
        "error": meta.get("error"),
        "created_at": _utc_now(),
    }
    with closing(get_conn()) as connection, connection:
        connection.execute(
            """
            INSERT INTO triage_suggestions (
                id, incident_id, raw_json, parsed_json, uncertain_fields_json,
                processing_ms, used_cache, retries, error, source_mode,
                tokens_used, created_at
            ) VALUES (
                :id, :incident_id, :raw_json, :parsed_json, :uncertain_fields_json,
                :processing_ms, :used_cache, :retries, :error, :source_mode,
                :tokens_used, :created_at
            )
            """,
            suggestion,
        )
        connection.execute(
            "UPDATE incidents SET status = 'triaged' WHERE id = ?", (incident_id,)
        )
        write_audit(
            incident_id,
            "triage_generated",
            meta["source_mode"],
            None,
            raw_output,
            conn=connection,
        )

    return {
        "id": suggestion["id"],
        "incident_id": incident_id,
        "raw_output": raw_output,
        "parsed": parsed_json,
        "processing_ms": suggestion["processing_ms"],
        "used_cache": bool(suggestion["used_cache"]),
        "source_mode": suggestion["source_mode"],
        "retries": suggestion["retries"],
        "tokens_used": suggestion["tokens_used"],
        "error": suggestion["error"],
        "created_at": suggestion["created_at"],
    }
