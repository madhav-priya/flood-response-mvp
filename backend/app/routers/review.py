import json
import uuid
from contextlib import closing
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter
from fastapi import HTTPException

from app.db import get_conn, row_to_dict
from app.schemas import ReviewAction
from app.services.audit_log import write_audit
from app.services.routing import load_graph

router = APIRouter()


def _utc_now() -> str:
    """Return the current UTC time as an ISO 8601 string."""
    return datetime.now(timezone.utc).isoformat()


@router.post("/incidents/{incident_id}/review")
def review_incident(incident_id: str, payload: ReviewAction) -> dict[str, Any]:
    """Persist the coordinator's decision without changing the Agnes record."""
    with closing(get_conn()) as connection, connection:
        incident = row_to_dict(
            connection.execute(
                "SELECT * FROM incidents WHERE id = ?", (incident_id,)
            ).fetchone()
        )
        if incident is None:
            raise HTTPException(status_code=404, detail="Incident not found.")
        if incident["status"] != "triaged":
            raise HTTPException(
                status_code=409,
                detail=f"Incident must be triaged before review; current status is {incident['status']}.",
            )

        suggestion = row_to_dict(
            connection.execute(
                """
                SELECT * FROM triage_suggestions
                WHERE incident_id = ? ORDER BY created_at DESC LIMIT 1
                """,
                (incident_id,),
            ).fetchone()
        )
        if suggestion is None:
            raise HTTPException(status_code=409, detail="Incident has no triage suggestion.")

        original_output = json.loads(suggestion["raw_json"])
        if payload.action == "revise":
            if payload.revised_triage is None:
                raise HTTPException(
                    status_code=422,
                    detail="revised_triage is required when action is revise.",
                )
            final_triage = payload.revised_triage.model_dump(mode="json")
        elif payload.action == "approve":
            final_triage = json.loads(suggestion["parsed_json"])
        else:
            final_triage = None

        if final_triage is not None and (
            final_triage["hazard_type"] == "unknown"
            or final_triage["severity"] == "unknown"
            or final_triage["road_blocked"] is None
        ):
            raise HTTPException(
                status_code=422,
                detail="Resolve hazard, severity, and road status before approval.",
            )

        graph = load_graph()
        if final_triage is not None and payload.location_node_id is None:
            raise HTTPException(status_code=422, detail="Select a location node before approval.")
        if payload.location_node_id is not None and payload.location_node_id not in graph:
            raise HTTPException(status_code=422, detail="Location node is not in the road graph.")
        edge_ids = {data["id"] for _, _, _, data in graph.edges(keys=True, data=True)}
        invalid_closures = set(payload.active_closure_ids or []) - edge_ids
        if invalid_closures:
            raise HTTPException(
                status_code=422,
                detail="One or more closure IDs are not in the road graph.",
            )

        stored_final = (
            {
                **final_triage,
                "_routing": {
                    "location_node_id": payload.location_node_id,
                    "active_closure_ids": payload.active_closure_ids,
                },
            }
            if final_triage is not None
            else None
        )
        review = {
            "id": str(uuid.uuid4()),
            "incident_id": incident_id,
            "action": payload.action,
            "final_triage_json": (
                json.dumps(stored_final, ensure_ascii=False)
                if stored_final is not None
                else None
            ),
            "note": payload.note,
            "created_at": _utc_now(),
        }
        new_status = "rejected" if payload.action == "reject" else "approved"
        connection.execute(
            """
            INSERT INTO reviews
                (id, incident_id, action, final_triage_json, note, created_at)
            VALUES
                (:id, :incident_id, :action, :final_triage_json, :note, :created_at)
            """,
            review,
        )
        connection.execute(
            "UPDATE incidents SET status = ? WHERE id = ?",
            (new_status, incident_id),
        )
        write_audit(
            incident_id,
            f"review_{payload.action}",
            "coordinator",
            original_output,
            final_triage,
            conn=connection,
        )

    return {
        "id": review["id"],
        "incident_id": incident_id,
        "action": review["action"],
        "final_triage": final_triage,
        "note": review["note"],
        "created_at": review["created_at"],
        "status": new_status,
    }
