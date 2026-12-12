import json
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import patch

from fastapi import HTTPException

from app.db import get_conn, init_db
from app.routers.review import review_incident
from app.schemas import ReviewAction


class ReviewTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp_dir = tempfile.TemporaryDirectory()
        self.db_patch = patch("app.db.DB_PATH", str(Path(self.temp_dir.name) / "test.db"))
        self.db_patch.start()
        init_db()
        triage = {
            "hazard_type": "unknown",
            "severity": "unknown",
            "location_text": "",
            "road_blocked": None,
            "blocked_roads": [],
            "supporting_quote": "",
            "confidence": 0,
            "uncertain_fields": ["hazard_type", "severity", "location_text"],
        }
        with closing(get_conn()) as connection, connection:
            connection.execute(
                "INSERT INTO incidents VALUES (?, ?, ?, ?, ?)",
                ("incident-1", "Unclear report", None, "triaged", "now"),
            )
            connection.execute(
                """INSERT INTO triage_suggestions (
                    id, incident_id, raw_json, parsed_json, uncertain_fields_json,
                    processing_ms, used_cache, retries, error, source_mode, tokens_used, created_at
                ) VALUES (?, ?, ?, ?, ?, 0, 0, 0, NULL, 'rule_fallback', 0, 'now')""",
                ("suggestion-1", "incident-1", json.dumps(triage), json.dumps(triage), "[]"),
            )

    def tearDown(self) -> None:
        self.db_patch.stop()
        self.temp_dir.cleanup()

    def test_approval_rejects_unresolved_hazard_and_severity(self) -> None:
        with self.assertRaises(HTTPException) as raised:
            review_incident("incident-1", ReviewAction(action="approve", note="Approve"))

        self.assertEqual(raised.exception.status_code, 422)

    def test_review_rejects_unknown_graph_node(self) -> None:
        revised = {
            "hazard_type": "flood",
            "severity": "high",
            "location_text": "Somewhere",
            "road_blocked": True,
            "blocked_roads": [],
            "supporting_quote": "flood",
            "confidence": 0.5,
            "uncertain_fields": [],
        }
        with self.assertRaises(HTTPException) as raised:
            review_incident(
                "incident-1",
                ReviewAction(
                    action="revise",
                    revised_triage=revised,
                    location_node_id="NOT_A_GRAPH_NODE",
                    active_closure_ids=[],
                    note="Revise",
                ),
            )

        self.assertEqual(raised.exception.status_code, 422)

    def test_review_requires_a_selected_graph_node(self) -> None:
        revised = {
            "hazard_type": "flood",
            "severity": "high",
            "location_text": "Somewhere",
            "road_blocked": True,
            "blocked_roads": [],
            "supporting_quote": "flood",
            "confidence": 0.5,
            "uncertain_fields": [],
        }
        with self.assertRaises(HTTPException) as raised:
            review_incident(
                "incident-1",
                ReviewAction(
                    action="revise",
                    revised_triage=revised,
                    active_closure_ids=[],
                    note="Revise",
                ),
            )

        self.assertEqual(raised.exception.status_code, 422)


if __name__ == "__main__":
    unittest.main()
