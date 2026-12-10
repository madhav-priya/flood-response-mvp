import json
import uuid
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import sqlite3

from fastapi import APIRouter, HTTPException, status

from app.db import get_conn, row_to_dict
from app.schemas import Incident, IncidentCreate

router = APIRouter()
SCENARIO_FILE = Path(__file__).resolve().parents[2] / "data" / "test_cases.json"


def _utc_now() -> str:
    """Return the current UTC time as an ISO 8601 string."""
    return datetime.now(timezone.utc).isoformat()


def _decode_json(value: str | None) -> Any:
    """Decode stored JSON while preserving SQL NULL as Python None."""
    return json.loads(value) if value is not None else None


def _latest(
    connection: sqlite3.Connection, table: str, incident_id: str
) -> dict[str, Any] | None:
    """Fetch the newest row for an incident from a fixed internal table name."""
    row = connection.execute(
        f"SELECT * FROM {table} WHERE incident_id = ? ORDER BY created_at DESC LIMIT 1",
        (incident_id,),
    ).fetchone()
    return row_to_dict(row)


@router.get("/incidents", response_model=list[Incident])
def list_incidents() -> list[dict[str, Any]]:
    """List incidents, newest first."""
    with closing(get_conn()) as connection:
        rows = connection.execute(
            "SELECT * FROM incidents ORDER BY created_at DESC"
        ).fetchall()
        return [row_to_dict(row) or {} for row in rows]


@router.post("/incidents", response_model=Incident, status_code=status.HTTP_201_CREATED)
def create_incident(payload: IncidentCreate) -> dict[str, Any]:
    """Create a new report in the new state."""
    incident = {
        "id": str(uuid.uuid4()),
        "report_text": payload.report_text,
        "scenario_id": payload.scenario_id,
        "status": "new",
        "created_at": _utc_now(),
    }
    with closing(get_conn()) as connection, connection:
        connection.execute(
            """
            INSERT INTO incidents (id, report_text, scenario_id, status, created_at)
            VALUES (:id, :report_text, :scenario_id, :status, :created_at)
            """,
            incident,
        )
    return incident


@router.get("/scenarios")
def list_scenarios() -> list[Any]:
    """List the synthetic reports used by the demo and evaluator."""
    if not SCENARIO_FILE.exists():
        return []
    scenarios = json.loads(SCENARIO_FILE.read_text(encoding="utf-8"))
    if not isinstance(scenarios, list):
        raise HTTPException(status_code=500, detail="Scenario fixture must contain a JSON list.")
    return scenarios


@router.get("/incidents/{incident_id}")
def get_incident(incident_id: str) -> dict[str, Any]:
    """Return an incident and its latest triage, review, and route plan."""
    with closing(get_conn()) as connection:
        incident = row_to_dict(
            connection.execute(
                "SELECT * FROM incidents WHERE id = ?", (incident_id,)
            ).fetchone()
        )
        if incident is None:
            raise HTTPException(status_code=404, detail="Incident not found.")

        suggestion = _latest(connection, "triage_suggestions", incident_id)
        if suggestion is not None:
            suggestion["raw_output"] = _decode_json(suggestion.pop("raw_json"))
            suggestion["parsed"] = _decode_json(suggestion.pop("parsed_json"))
            suggestion["uncertain_fields"] = _decode_json(
                suggestion.pop("uncertain_fields_json")
            )

        review = _latest(connection, "reviews", incident_id)
        if review is not None:
            review["final_triage"] = _decode_json(review.pop("final_triage_json"))

        plan = _latest(connection, "route_plans", incident_id)
        if plan is not None:
            plan["closure_aware"] = _decode_json(plan.pop("closure_aware_json"))
            plan["baseline"] = _decode_json(plan.pop("baseline_json"))
            plan["assumptions"] = _decode_json(plan.pop("assumptions_json"))

    return {
        **incident,
        "triage_suggestion": suggestion,
        "review": review,
        "route_plan": plan,
    }
