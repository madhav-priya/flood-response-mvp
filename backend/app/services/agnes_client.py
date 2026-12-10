import json
import re
import sqlite3
import time
from contextlib import closing
from pathlib import Path
from typing import Any

import httpx

from app.config import AGNES_API_KEY, AGNES_API_URL, AGNES_MODEL, USE_CACHED_AGNES
from app.db import get_conn
from app.services.triage_validator import validate_triage

DATA_DIR = Path(__file__).resolve().parents[2] / "data"
TRIAGE_FIELDS = {
    "hazard_type",
    "severity",
    "location_text",
    "road_blocked",
    "blocked_roads",
    "supporting_quote",
    "confidence",
    "uncertain_fields",
}
SYSTEM_PROMPT = (
    "You are a triage assistant for an emergency coordinator. Read the incident "
    "report and return ONLY valid JSON with keys: hazard_type "
    "(flood|roadblock|other), severity (low|medium|high|critical), location_text, "
    "road_blocked (true|false|null), blocked_roads (list of road names mentioned), "
    "supporting_quote (an exact phrase copied from the report), confidence "
    "(0 to 1), uncertain_fields (list of keys you are unsure about). Do not invent "
    "information not in the report. Do not suggest routes. Do not output coordinates. "
    "If a field is unknown use null and list it in uncertain_fields."
)


def _call_agnes(messages: list[dict[str, str]]) -> str:
    """Send one triage request and return the assistant's text response."""
    # TODO: Adapt the endpoint, request body, and response parsing to the Agnes docs.
    if not AGNES_API_URL:
        raise ValueError("AGNES_API_URL is not configured.")
    headers = {"Content-Type": "application/json"}
    if AGNES_API_KEY:
        headers["Authorization"] = f"Bearer {AGNES_API_KEY}"

    with httpx.Client(timeout=20.0) as client:
        response = client.post(
            AGNES_API_URL,
            headers=headers,
            json={"model": AGNES_MODEL, "messages": messages},
        )
        response.raise_for_status()
        payload = response.json()

    try:
        content = payload["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError) as exc:
        raise ValueError("Agnes response did not contain assistant message content.") from exc
    if not isinstance(content, str):
        raise ValueError("Agnes assistant content must be a JSON string.")
    return content


def _strip_markdown_fences(content: str) -> str:
    """Remove an optional Markdown code fence around JSON text."""
    stripped = content.strip()
    fenced = re.fullmatch(
        r"```(?:json)?\s*(.*?)\s*```", stripped, flags=re.IGNORECASE | re.DOTALL
    )
    return fenced.group(1).strip() if fenced else stripped


def _parse_agnes_output(content: str) -> dict[str, Any]:
    """Parse only the supported triage fields from Agnes JSON."""
    parsed = json.loads(_strip_markdown_fences(content))
    if not isinstance(parsed, dict):
        raise ValueError("Agnes output must be a JSON object.")
    return {key: value for key, value in parsed.items() if key in TRIAGE_FIELDS}


def _scenario_id_for(incident_id: str) -> str | None:
    """Resolve the incident's cache key from fixtures or SQLite."""
    cases_path = DATA_DIR / "test_cases.json"
    if cases_path.exists():
        cases = json.loads(cases_path.read_text(encoding="utf-8"))
        if isinstance(cases, list):
            for case in cases:
                if isinstance(case, dict) and case.get("id") == incident_id:
                    scenario_id = case.get("scenario_id")
                    return str(scenario_id) if scenario_id is not None else None

    try:
        with closing(get_conn()) as connection:
            row = connection.execute(
                "SELECT scenario_id FROM incidents WHERE id = ?", (incident_id,)
            ).fetchone()
    except sqlite3.OperationalError:
        return None
    if row is None or row["scenario_id"] is None:
        return None
    return str(row["scenario_id"])


def _read_cache() -> dict[str, Any]:
    """Read the checked-in Agnes response cache."""
    cache_path = DATA_DIR / "agnes_cache.json"
    if not cache_path.exists():
        return {}
    value = json.loads(cache_path.read_text(encoding="utf-8"))
    if not isinstance(value, dict):
        raise ValueError("Agnes cache must contain an object keyed by scenario_id.")
    return value


def _empty_triage() -> dict[str, Any]:
    """Return a valid but fully uncertain result for a failed triage request."""
    return {
        "hazard_type": "other",
        "severity": "low",
        "location_text": "",
        "road_blocked": None,
        "blocked_roads": [],
        "supporting_quote": "",
        "confidence": 0.0,
        "uncertain_fields": sorted(TRIAGE_FIELDS),
    }


def _cached_result(
    scenario_id: str | None, processing_ms: int, retries: int, error: str | None
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Return a validated cached result or an explicit cache-miss failure."""
    cached = _read_cache().get(scenario_id) if scenario_id is not None else None
    if not isinstance(cached, dict):
        reason = error or f"No Agnes cache entry for scenario {scenario_id!r}."
        return _empty_triage(), {
            "processing_ms": processing_ms,
            "used_cache": False,
            "retries": retries,
            "error": reason,
        }
    triage = validate_triage(cached).model_dump(mode="json")
    return triage, {
        "processing_ms": processing_ms,
        "used_cache": True,
        "retries": retries,
        "error": error,
    }


def run_cached_triage(
    incident_id: str, report_text: str
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Return a cached triage for deterministic offline evaluation."""
    del report_text
    scenario_id = _scenario_id_for(incident_id)
    return _cached_result(scenario_id, 0, 0, None)


def run_triage(
    incident_id: str, report_text: str
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Extract and validate structured triage, using cache after configured failure."""
    started = time.monotonic()
    scenario_id = _scenario_id_for(incident_id)
    if USE_CACHED_AGNES:
        return _cached_result(scenario_id, 0, 0, None)

    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": report_text},
    ]
    retries = 0
    error: str | None = None
    if not AGNES_API_URL:
        return _cached_result(
            scenario_id, 0, 0, "AGNES_API_URL is not configured."
        )

    for attempt in range(3):
        try:
            raw_triage = _parse_agnes_output(_call_agnes(messages))
            triage = validate_triage(raw_triage).model_dump(mode="json")
            return triage, {
                "processing_ms": max(0, round((time.monotonic() - started) * 1000)),
                "used_cache": False,
                "retries": retries,
                "error": None,
            }
        except (httpx.TimeoutException, json.JSONDecodeError, ValueError) as exc:
            error = str(exc)
            if attempt < 2:
                retries += 1
                continue
        except httpx.HTTPError as exc:
            error = str(exc)
        break

    processing_ms = max(0, round((time.monotonic() - started) * 1000))
    return _cached_result(scenario_id, processing_ms, retries, error)
