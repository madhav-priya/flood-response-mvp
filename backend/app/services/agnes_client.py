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


def _call_agnes(messages: list[dict[str, str]]) -> tuple[str, int]:
    """Call the configured Agnes chat-completions endpoint and return text and token usage."""
    if not AGNES_API_URL or not AGNES_API_KEY or not AGNES_MODEL:
        raise ValueError("Agnes URL, API key, and model must all be configured.")
    if not AGNES_API_URL.startswith("https://"):
        raise ValueError("AGNES_API_URL must use HTTPS.")

    with httpx.Client(timeout=15.0) as client:
        response = client.post(
            AGNES_API_URL,
            headers={
                "Authorization": f"Bearer {AGNES_API_KEY}",
                "Content-Type": "application/json",
            },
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
    usage = payload.get("usage", {})
    tokens_used = usage.get("total_tokens", 0) if isinstance(usage, dict) else 0
    return content, tokens_used if isinstance(tokens_used, int) and tokens_used >= 0 else 0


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


def _scenario_id_for(incident_id: str, report_text: str) -> str | None:
    """Allow cached suggestions only for exact synthetic fixture reports."""
    cases_path = DATA_DIR / "test_cases.json"
    cases: list[Any] = []
    if cases_path.exists():
        loaded_cases = json.loads(cases_path.read_text(encoding="utf-8"))
        cases = loaded_cases if isinstance(loaded_cases, list) else []
        if isinstance(cases, list):
            for case in cases:
                if (
                    isinstance(case, dict)
                    and case.get("id") == incident_id
                    and case.get("report_text") == report_text
                ):
                    scenario_id = case.get("scenario_id")
                    return str(scenario_id) if scenario_id is not None else None

    try:
        with closing(get_conn()) as connection:
            row = connection.execute(
                "SELECT scenario_id, report_text FROM incidents WHERE id = ?", (incident_id,)
            ).fetchone()
    except sqlite3.OperationalError:
        return None
    if row is None or row["scenario_id"] is None or row["report_text"] != report_text:
        return None
    if cases_path.exists() and isinstance(cases, list):
        for case in cases:
            if (
                isinstance(case, dict)
                and case.get("scenario_id") == row["scenario_id"]
                and case.get("report_text") == report_text
            ):
                return str(row["scenario_id"])
    return None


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
        "hazard_type": "unknown",
        "severity": "unknown",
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
    try:
        cache = _read_cache()
    except (OSError, json.JSONDecodeError, ValueError):
        cache = {}
    cached = cache.get(scenario_id) if scenario_id is not None else None
    if not isinstance(cached, dict):
        reason = error or f"No Agnes cache entry for scenario {scenario_id!r}."
        return _empty_triage(), {
            "processing_ms": processing_ms,
            "used_cache": False,
            "source_mode": "unavailable",
            "retries": retries,
            "tokens_used": 0,
            "error": reason,
        }
    triage = validate_triage(cached).model_dump(mode="json")
    return triage, {
        "processing_ms": processing_ms,
        "used_cache": True,
        "source_mode": "cached_demo",
        "retries": retries,
        "tokens_used": 0,
        "error": error,
    }


def run_cached_triage(
    incident_id: str, report_text: str
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Return a cached triage for deterministic offline evaluation."""
    del report_text
    scenario_id = _scenario_id_for(incident_id, report_text)
    return _cached_result(scenario_id, 0, 0, None)


def _rule_fallback(
    report_text: str, processing_ms: int, retries: int, error: str | None
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Return conservative keyword matches with all unsupported fields unknown."""
    flood_match = re.search(r"\b(?:floodwater|flooded|flood)\b", report_text, re.IGNORECASE)
    blocked_match = re.search(
        r"\b(?:roadblock|blocked|closed|impassable)\b", report_text, re.IGNORECASE
    )
    open_match = re.search(r"\b(?:open|not blocked|no closure|passable)\b", report_text, re.IGNORECASE)
    hazard_type = "flood" if flood_match else "roadblock" if blocked_match else "unknown"
    road_blocked = True if blocked_match and not open_match else False if open_match and not blocked_match else None
    evidence = flood_match or blocked_match or open_match
    uncertain = ["severity", "location_text", "blocked_roads", "confidence"]
    if hazard_type == "unknown":
        uncertain.append("hazard_type")
    if road_blocked is None:
        uncertain.append("road_blocked")
    return (
        {
            "hazard_type": hazard_type,
            "severity": "unknown",
            "location_text": "",
            "road_blocked": road_blocked,
            "blocked_roads": [],
            "supporting_quote": evidence.group(0) if evidence else "",
            "confidence": 0.0,
            "uncertain_fields": uncertain,
        },
        {
            "processing_ms": processing_ms,
            "used_cache": False,
            "source_mode": "rule_fallback",
            "retries": retries,
            "tokens_used": 0,
            "error": error or "Agnes is unavailable; only explicit keyword matches are shown.",
        },
    )


def _offline_result(
    scenario_id: str | None,
    report_text: str,
    processing_ms: int,
    retries: int,
    error: str | None,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Use an exact demo fixture, then a clearly labeled conservative rule fallback."""
    triage, meta = _cached_result(scenario_id, processing_ms, retries, error)
    if meta["source_mode"] == "cached_demo":
        meta["tokens_used"] = 0
        return triage, meta
    return _rule_fallback(report_text, processing_ms, retries, error or meta["error"])


def run_triage(
    incident_id: str, report_text: str
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Extract and validate structured triage, using cache after configured failure."""
    started = time.monotonic()
    scenario_id = _scenario_id_for(incident_id, report_text)
    if USE_CACHED_AGNES:
        return _offline_result(scenario_id, report_text, 0, 0, None)

    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": report_text},
    ]
    retries = 0
    error: str | None = None
    if not AGNES_API_URL or not AGNES_API_KEY or not AGNES_MODEL:
        return _offline_result(
            scenario_id,
            report_text,
            0,
            0,
            "Agnes URL, API key, or model is not configured.",
        )

    for attempt in range(3):
        try:
            content, tokens_used = _call_agnes(messages)
            raw_triage = _parse_agnes_output(content)
            triage = validate_triage(raw_triage).model_dump(mode="json")
            return triage, {
                "processing_ms": max(0, round((time.monotonic() - started) * 1000)),
                "used_cache": False,
                "source_mode": "agnes_live",
                "retries": retries,
                "tokens_used": tokens_used,
                "error": None,
            }
        except httpx.HTTPStatusError as exc:
            status_code = exc.response.status_code
            error = f"Agnes API returned HTTP {status_code}."
            retryable = status_code == 429 or 500 <= status_code <= 599
        except (httpx.RequestError, json.JSONDecodeError, ValueError) as exc:
            error = "Agnes request failed or returned invalid triage data."
            retryable = True

        if retryable and attempt < 2:
            retries += 1
            time.sleep(2**attempt)
            continue
        break

    processing_ms = max(0, round((time.monotonic() - started) * 1000))
    return _offline_result(scenario_id, report_text, processing_ms, retries, error)
