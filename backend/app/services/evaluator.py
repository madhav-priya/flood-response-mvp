import json
from pathlib import Path
from typing import Any

from app.services.agnes_client import run_cached_triage
from app.services.routing import compute_plan, match_location
from app.services.triage_validator import validate_triage

DATA_DIR = Path(__file__).resolve().parents[2] / "data"


def _load_cases() -> list[dict[str, Any]]:
    """Read test cases in fixed ID order."""
    value = json.loads((DATA_DIR / "test_cases.json").read_text(encoding="utf-8"))
    if not isinstance(value, list):
        raise ValueError("Test cases fixture must contain a JSON list.")
    cases = [case for case in value if isinstance(case, dict)]
    return sorted(cases, key=lambda case: str(case.get("id", "")))


def _rate(correct: int, total: int) -> float:
    """Return a rounded accuracy value, or zero when no cases were scored."""
    return round(correct / total, 4) if total else 0.0


def run_all() -> dict[str, Any]:
    """Run deterministic cache-backed triage and route metrics for every case."""
    cases = _load_cases()
    rows: list[dict[str, Any]] = []
    counters = {
        "hazard_type": 0,
        "severity": 0,
        "road_blocked": 0,
        "location_match": 0,
        "closure_aware_pass": 0,
        "baseline_pass": 0,
        "failures": 0,
        "used_cache": 0,
        "retries": 0,
        "processing_ms": 0,
        "eta_difference_count": 0,
    }
    eta_differences: list[float] = []

    for case in cases:
        case_id = str(case.get("id", ""))
        scenario_id = str(case.get("scenario_id", ""))
        report_text = str(case.get("report_text", ""))
        ground_truth = case.get("ground_truth", {})
        if not isinstance(ground_truth, dict):
            raise ValueError(f"Ground truth for test case {case_id!r} must be an object.")

        raw_triage, meta = run_cached_triage(case_id, report_text)
        triage = validate_triage(raw_triage).model_dump(mode="json")
        hazard_correct = triage["hazard_type"] == ground_truth.get("hazard_type")
        severity_correct = triage["severity"] == ground_truth.get("severity")
        road_blocked_correct = triage["road_blocked"] == ground_truth.get("road_blocked")
        matched_node_id, match_score = match_location(triage["location_text"])
        location_correct = matched_node_id == ground_truth.get("location_node_id")

        closed_edge_ids = ground_truth.get("closed_edge_ids", [])
        if not isinstance(closed_edge_ids, list):
            raise ValueError(f"closed_edge_ids for test case {case_id!r} must be a list.")
        plan = compute_plan(
            incident={
                "id": case_id,
                "scenario_id": scenario_id,
                "report_text": report_text,
            },
            final_triage=triage,
            location_node_id=ground_truth.get("location_node_id") or matched_node_id,
            active_closure_ids=[str(edge_id) for edge_id in closed_edge_ids],
        )
        closure_route = plan["closure_aware"]
        baseline_route = plan["baseline"]
        closure_pass = (
            closure_route["eta_minutes"] is not None
            and not closure_route["closed_edges_crossed"]
        )
        baseline_pass = (
            baseline_route["eta_minutes"] is not None
            and not baseline_route["closed_edges_crossed"]
        )
        closure_difference: float | None = None
        if (
            closure_route["eta_minutes"] is not None
            and baseline_route["eta_minutes"] is not None
        ):
            closure_difference = round(
                closure_route["eta_minutes"] - baseline_route["eta_minutes"], 4
            )
            eta_differences.append(closure_difference)

        error = meta.get("error")
        counters["hazard_type"] += int(hazard_correct)
        counters["severity"] += int(severity_correct)
        counters["road_blocked"] += int(road_blocked_correct)
        counters["location_match"] += int(location_correct)
        counters["closure_aware_pass"] += int(closure_pass)
        counters["baseline_pass"] += int(baseline_pass)
        counters["failures"] += int(error is not None)
        counters["used_cache"] += int(bool(meta.get("used_cache", False)))
        counters["retries"] += int(meta.get("retries", 0))
        counters["processing_ms"] += int(meta.get("processing_ms", 0))
        counters["eta_difference_count"] += int(closure_difference is not None)

        rows.append(
            {
                "id": case_id,
                "scenario_id": scenario_id,
                "triage": triage,
                "triage_accuracy": {
                    "hazard_type": hazard_correct,
                    "severity": severity_correct,
                    "road_blocked": road_blocked_correct,
                },
                "matched_location_node_id": matched_node_id,
                "location_match_score": round(match_score, 4),
                "location_match_correct": location_correct,
                "closure_aware_route_constraint_pass": closure_pass,
                "baseline_route_pass": baseline_pass,
                "eta_difference_minutes": closure_difference,
                "processing_ms": int(meta.get("processing_ms", 0)),
                "used_cache": bool(meta.get("used_cache", False)),
                "retries": int(meta.get("retries", 0)),
                "failure": error is not None,
                "error": error,
            }
        )

    total = len(rows)
    aggregate = {
        "case_count": total,
        "triage_accuracy": {
            "hazard_type": _rate(counters["hazard_type"], total),
            "severity": _rate(counters["severity"], total),
            "road_blocked": _rate(counters["road_blocked"], total),
        },
        "location_match_accuracy": _rate(counters["location_match"], total),
        "closure_aware_route_constraint_pass_rate": _rate(
            counters["closure_aware_pass"], total
        ),
        "baseline_route_pass_rate": _rate(counters["baseline_pass"], total),
        "mean_eta_difference_minutes": (
            round(sum(eta_differences) / len(eta_differences), 4)
            if eta_differences
            else None
        ),
        "processing_ms_total": counters["processing_ms"],
        "processing_ms_average": (
            round(counters["processing_ms"] / total, 2) if total else 0.0
        ),
        "used_cache_count": counters["used_cache"],
        "retries_total": counters["retries"],
        "failures": counters["failures"],
    }
    return {"per_case": rows, "aggregate": aggregate}
