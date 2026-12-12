import json
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import httpx

from app.services.agnes_client import _scenario_id_for, run_triage


def _http_error(status_code: int) -> httpx.HTTPStatusError:
    request = httpx.Request("POST", "https://agnes.example/v1/chat/completions")
    response = httpx.Response(status_code, request=request)
    return httpx.HTTPStatusError("request failed", request=request, response=response)


class AgnesClientTests(unittest.TestCase):
    def setUp(self) -> None:
        self.valid_output = json.dumps(
            {
                "hazard_type": "flood",
                "severity": "high",
                "location_text": "Bellandur underpass",
                "road_blocked": True,
                "blocked_roads": [],
                "supporting_quote": "Floodwater is covering the underpass.",
                "confidence": 0.8,
                "uncertain_fields": [],
            }
        )

    def test_retries_rate_limit_and_server_errors_before_success(self) -> None:
        with (
            patch("app.services.agnes_client.AGNES_API_URL", "https://agnes.example/v1/chat/completions"),
            patch("app.services.agnes_client.AGNES_API_KEY", "test-key"),
            patch("app.services.agnes_client.AGNES_MODEL", "test-model"),
            patch("app.services.agnes_client.USE_CACHED_AGNES", False),
            patch("app.services.agnes_client._scenario_id_for", return_value=None),
            patch("app.services.agnes_client._call_agnes", side_effect=[_http_error(429), _http_error(503), (self.valid_output, 41)]) as call,
            patch("app.services.agnes_client.time.sleep") as sleep,
        ):
            triage, meta = run_triage("custom-1", "Floodwater is covering a road.")

        self.assertEqual(call.call_count, 3)
        self.assertEqual(sleep.call_count, 2)
        self.assertEqual(triage["hazard_type"], "flood")
        self.assertEqual(meta["source_mode"], "agnes_live")
        self.assertEqual(meta["retries"], 2)
        self.assertEqual(meta["tokens_used"], 41)

    def test_custom_offline_report_is_marked_rule_fallback_and_stays_uncertain(self) -> None:
        with (
            patch("app.services.agnes_client.USE_CACHED_AGNES", True),
            patch("app.services.agnes_client._scenario_id_for", return_value=None),
            patch("app.services.agnes_client._read_cache", return_value={}),
        ):
            triage, meta = run_triage(
                "custom-2", "Floodwater is visible and the road is closed."
            )

        self.assertEqual(meta["source_mode"], "rule_fallback")
        self.assertFalse(meta["used_cache"])
        self.assertEqual(triage["hazard_type"], "flood")
        self.assertEqual(triage["severity"], "unknown")
        self.assertEqual(triage["location_text"], "")
        self.assertEqual(triage["confidence"], 0)

    def test_negated_road_closure_is_not_reported_as_blocked(self) -> None:
        with (
            patch("app.services.agnes_client.USE_CACHED_AGNES", True),
            patch("app.services.agnes_client._scenario_id_for", return_value=None),
            patch("app.services.agnes_client._read_cache", return_value={}),
        ):
            triage, _ = run_triage("custom-4", "The road is not blocked despite the flood.")

        self.assertIsNone(triage["road_blocked"])
        self.assertIn("road_blocked", triage["uncertain_fields"])

    def test_non_retryable_auth_failure_does_not_retry(self) -> None:
        with (
            patch("app.services.agnes_client.AGNES_API_URL", "https://agnes.example/v1/chat/completions"),
            patch("app.services.agnes_client.AGNES_API_KEY", "test-key"),
            patch("app.services.agnes_client.AGNES_MODEL", "test-model"),
            patch("app.services.agnes_client.USE_CACHED_AGNES", False),
            patch("app.services.agnes_client._scenario_id_for", return_value=None),
            patch("app.services.agnes_client._call_agnes", side_effect=_http_error(401)) as call,
            patch("app.services.agnes_client.time.sleep") as sleep,
        ):
            _, meta = run_triage("custom-3", "Road blocked by floodwater.")

        self.assertEqual(call.call_count, 1)
        self.assertEqual(sleep.call_count, 0)
        self.assertEqual(meta["source_mode"], "rule_fallback")

    def test_cache_scenario_must_match_the_original_report_text(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            data_dir = Path(directory)
            (data_dir / "test_cases.json").write_text(
                json.dumps(
                    [{"id": "fixture", "scenario_id": "scenario-1", "report_text": "Canonical flood report."}]
                ),
                encoding="utf-8",
            )
            connection = sqlite3.connect(":memory:")
            connection.row_factory = sqlite3.Row
            connection.execute(
                "CREATE TABLE incidents (id TEXT, scenario_id TEXT, report_text TEXT)"
            )
            connection.execute(
                "INSERT INTO incidents VALUES ('custom', 'scenario-1', 'Modified flood report.')"
            )
            with (
                patch("app.services.agnes_client.DATA_DIR", data_dir),
                patch("app.services.agnes_client.get_conn", return_value=connection),
            ):
                scenario_id = _scenario_id_for("custom", "Modified flood report.")

        self.assertIsNone(scenario_id)


if __name__ == "__main__":
    unittest.main()
