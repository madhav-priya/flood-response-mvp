import json
import math
from typing import Any

from pydantic import ValidationError

from app.schemas import TriageResult

_REQUIRED_FIELDS = (
    "hazard_type",
    "severity",
    "location_text",
    "road_blocked",
    "blocked_roads",
    "supporting_quote",
    "confidence",
    "uncertain_fields",
)


def validate_triage(raw_output: Any) -> TriageResult:
    """Normalize untrusted AI output and mark absent or low-confidence fields."""
    data: Any = raw_output
    if isinstance(data, str):
        try:
            data = json.loads(data)
        except (json.JSONDecodeError, TypeError):
            data = {}
    if not isinstance(data, dict):
        data = {}

    uncertain: list[str] = []
    supplied_uncertain = data.get("uncertain_fields")
    if isinstance(supplied_uncertain, list):
        uncertain.extend(item for item in supplied_uncertain if isinstance(item, str))
    elif "uncertain_fields" in data:
        uncertain.append("uncertain_fields")

    for field in _REQUIRED_FIELDS:
        if field not in data:
            uncertain.append(field)

    hazard_type = data.get("hazard_type")
    if not isinstance(hazard_type, str) or hazard_type not in {
        "flood",
        "roadblock",
        "other",
        "unknown",
    }:
        hazard_type = "unknown"
        uncertain.append("hazard_type")

    severity = data.get("severity")
    if not isinstance(severity, str) or severity not in {
        "low",
        "medium",
        "high",
        "critical",
        "unknown",
    }:
        severity = "unknown"
        uncertain.append("severity")

    location_text = data.get("location_text")
    if not isinstance(location_text, str):
        location_text = ""
        uncertain.append("location_text")

    road_blocked = data.get("road_blocked")
    if road_blocked is not None and not isinstance(road_blocked, bool):
        road_blocked = None
        uncertain.append("road_blocked")

    blocked_roads_value = data.get("blocked_roads")
    if not isinstance(blocked_roads_value, list):
        blocked_roads: list[str] = []
        uncertain.append("blocked_roads")
    else:
        blocked_roads = [road for road in blocked_roads_value if isinstance(road, str)]
        if len(blocked_roads) != len(blocked_roads_value):
            uncertain.append("blocked_roads")

    supporting_quote = data.get("supporting_quote")
    if not isinstance(supporting_quote, str):
        supporting_quote = ""
        uncertain.append("supporting_quote")

    confidence_value = data.get("confidence")
    try:
        numeric_confidence = (
            float(confidence_value)
            if not isinstance(confidence_value, bool)
            and isinstance(confidence_value, (int, float))
            else math.nan
        )
    except (OverflowError, TypeError, ValueError):
        numeric_confidence = math.nan
    if not math.isfinite(numeric_confidence) or not 0 <= numeric_confidence <= 1:
        confidence = 0.0
        uncertain.append("confidence")
    else:
        confidence = numeric_confidence
        if confidence < 0.6:
            uncertain.append("confidence")

    normalized = {
        "hazard_type": hazard_type,
        "severity": severity,
        "location_text": location_text,
        "road_blocked": road_blocked,
        "blocked_roads": blocked_roads,
        "supporting_quote": supporting_quote,
        "confidence": confidence,
        "uncertain_fields": list(dict.fromkeys(uncertain)),
    }
    try:
        return TriageResult.model_validate(normalized)
    except (ValidationError, TypeError, ValueError):
        return TriageResult(
            hazard_type="unknown",
            severity="unknown",
            location_text="",
            road_blocked=None,
            blocked_roads=[],
            supporting_quote="",
            confidence=0.0,
            uncertain_fields=list(_REQUIRED_FIELDS),
        )
