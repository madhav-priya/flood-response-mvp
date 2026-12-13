import json
import uuid
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import APIRouter
from fastapi import HTTPException

from app.db import get_conn, row_to_dict
from app.schemas import RoutePlan
from app.services.audit_log import write_audit
from app.services.routing import compute_plan, load_graph, match_location

router = APIRouter()
DATA_DIR = Path(__file__).resolve().parents[2] / "data"


def _utc_now() -> str:
    """Return the current UTC time as an ISO 8601 string."""
    return datetime.now(timezone.utc).isoformat()


def _load_json(filename: str) -> Any:
    """Load one known graph fixture from the backend data directory."""
    return json.loads((DATA_DIR / filename).read_text(encoding="utf-8"))


@router.get("/graph")
def get_graph() -> dict[str, Any]:
    """Return the clipped OSM network and demo closure presets."""
    graph = _load_json("road_graph_osm.json")
    return {
        "zone_name": graph.get("zone_name"),
        "nodes": graph.get("nodes", []),
        "edges": graph.get("edges", []),
        "closures": {},
        "source": graph.get("source"),
        "extract_date": graph.get("extract_date"),
        "disclaimer": graph.get("disclaimer"),
    }


@router.get("/demo-preview")
def get_demo_preview() -> dict[str, Any]:
    """Return a read-only sample triage and route using the current OSM graph."""
    graph_data = _load_json("road_graph_osm.json")
    location_text = "Bellandur Lake Road"
    location_node_id, _ = match_location(location_text)
    if location_node_id is None:
        raise HTTPException(status_code=503, detail="Demo location is not available in the road graph.")

    sample_incident = {"id": "landing-page-demo"}
    sample_triage = {"location_text": location_text}
    baseline = compute_plan(sample_incident, sample_triage, location_node_id, [])
    path_nodes = baseline["baseline"]["node_ids"]
    graph = load_graph()
    path_edges = []
    for source, target in zip(path_nodes, path_nodes[1:]):
        path_edges.extend(
            str(data["id"])
            for data in (graph.get_edge_data(source, target) or {}).values()
        )
    if not path_edges:
        raise HTTPException(status_code=503, detail="No sample route is available in the road graph.")

    closure_id = path_edges[len(path_edges) // 2]
    route_plan = compute_plan(sample_incident, sample_triage, location_node_id, [closure_id])
    edge_by_id = {edge["id"]: edge for edge in graph_data.get("edges", [])}
    sample_report = "Water is covering the service lane near Bellandur Lake Road. Vehicles cannot pass."
    return {
        "source": "synthetic demonstration sample; not an Agnes API response",
        "report_text": sample_report,
        "triage": {
            "hazard_type": "flood",
            "severity": "high",
            "location_text": location_text,
            "road_blocked": True,
            "supporting_quote": "Vehicles cannot pass.",
            "uncertain_fields": ["water depth", "number of people affected"],
        },
        "location_node_id": location_node_id,
        "active_closure_ids": [closure_id],
        "closure_road_name": edge_by_id.get(closure_id, {}).get("road_name", "Road closure"),
        "route_plan": route_plan,
    }


@router.post("/incidents/{incident_id}/plan", response_model=RoutePlan)
def plan_incident(incident_id: str) -> dict[str, Any]:
    """Compute and persist route comparisons for an approved incident."""
    with closing(get_conn()) as connection:
        incident = row_to_dict(
            connection.execute(
                "SELECT * FROM incidents WHERE id = ?", (incident_id,)
            ).fetchone()
        )
        if incident is None:
            raise HTTPException(status_code=404, detail="Incident not found.")
        if incident["status"] != "approved":
            raise HTTPException(
                status_code=409,
                detail=f"Incident must be approved before planning; current status is {incident['status']}.",
            )
        review = row_to_dict(
            connection.execute(
                """
                SELECT * FROM reviews
                WHERE incident_id = ? ORDER BY created_at DESC LIMIT 1
                """,
                (incident_id,),
            ).fetchone()
        )

    if review is None or review["final_triage_json"] is None:
        raise HTTPException(status_code=409, detail="Incident has no approved triage.")
    final_triage = json.loads(review["final_triage_json"])
    routing = final_triage.pop("_routing", {})
    plan = compute_plan(
        incident=incident,
        final_triage=final_triage,
        location_node_id=routing.get("location_node_id"),
        active_closure_ids=routing.get("active_closure_ids"),
    )

    route_plan = {
        "id": str(uuid.uuid4()),
        "incident_id": incident_id,
        "unit_id": plan["unit_id"],
        "closure_aware_json": json.dumps(plan["closure_aware"], ensure_ascii=False),
        "baseline_json": json.dumps(plan["baseline"], ensure_ascii=False),
        "assumptions_json": json.dumps(plan.get("assumptions", []), ensure_ascii=False),
        "created_at": _utc_now(),
    }
    with closing(get_conn()) as connection, connection:
        connection.execute(
            """
            INSERT INTO route_plans (
                id, incident_id, unit_id, closure_aware_json, baseline_json,
                assumptions_json, created_at
            ) VALUES (
                :id, :incident_id, :unit_id, :closure_aware_json, :baseline_json,
                :assumptions_json, :created_at
            )
            """,
            route_plan,
        )
        connection.execute(
            "UPDATE incidents SET status = 'planned' WHERE id = ?", (incident_id,)
        )
        write_audit(
            incident_id,
            "route_planned",
            "system",
            None,
            {
                "closure_aware": plan["closure_aware"],
                "baseline": plan["baseline"],
            },
            conn=connection,
        )

    return {
        "id": route_plan["id"],
        "incident_id": incident_id,
        "unit_id": route_plan["unit_id"],
        "closure_aware": plan["closure_aware"],
        "baseline": plan["baseline"],
        "assumptions": plan.get("assumptions", []),
        "created_at": route_plan["created_at"],
    }
