from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class TriageResult(BaseModel):
    """Coordinator-facing interpretation of an incident report."""

    model_config = ConfigDict(extra="ignore")

    hazard_type: Literal["flood", "roadblock", "other", "unknown"]
    severity: Literal["low", "medium", "high", "critical", "unknown"]
    location_text: str
    road_blocked: bool | None
    blocked_roads: list[str]
    supporting_quote: str
    confidence: float = Field(ge=0, le=1)
    uncertain_fields: list[str]


class IncidentCreate(BaseModel):
    """New incident report."""

    report_text: str = Field(min_length=1, max_length=4000, strip_whitespace=True)
    scenario_id: str | None = None


class Incident(BaseModel):
    """Incident record returned by the API."""

    id: str
    report_text: str
    scenario_id: str | None
    status: Literal["new", "triaged", "approved", "rejected", "planned"]
    created_at: str


class ReviewAction(BaseModel):
    """Coordinator decision and optional routing context."""

    action: Literal["approve", "revise", "reject"]
    revised_triage: TriageResult | None = None
    location_node_id: str | None = None
    active_closure_ids: list[str] | None = None
    note: str


class RouteResult(BaseModel):
    """One simulated route result."""

    node_ids: list[str]
    coordinates: list[list[float]]
    eta_minutes: float | None
    distance_m: float | None
    closed_edges_crossed: list[str]
    error: str | None = None


class RoutePlan(BaseModel):
    """Stored comparison between closure-aware and baseline routes."""

    id: str
    incident_id: str
    unit_id: str | None
    closure_aware: RouteResult
    baseline: RouteResult
    assumptions: list[str]
    created_at: str


class AuditEntry(BaseModel):
    """Chronological audit log record."""

    id: str
    incident_id: str
    event_type: str
    actor: str
    before: Any = None
    after: Any = None
    created_at: str


class EvaluationSummary(BaseModel):
    """Saved evaluation run result."""

    id: str
    results: dict[str, Any]
    created_at: str
