import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.main import app
from app.services.routing import load_graph


def osm_test_node() -> str:
    return next(iter(load_graph().nodes))


class ApiWorkflowTests(unittest.TestCase):
    def test_custom_incident_runs_through_triage_review_plan_and_audit(self) -> None:
        triage = {
            "hazard_type": "flood",
            "severity": "high",
            "location_text": "Kadubeesanahalli Junction",
            "road_blocked": True,
            "blocked_roads": ["Outer Ring Road"],
            "supporting_quote": "Flood water is blocking the road.",
            "confidence": 0.8,
            "uncertain_fields": [],
        }
        metadata = {
            "processing_ms": 1,
            "used_cache": False,
            "source_mode": "agnes_live",
            "retries": 0,
            "tokens_used": 12,
            "error": None,
        }
        with tempfile.TemporaryDirectory() as directory, patch(
            "app.db.DB_PATH", str(Path(directory) / "workflow.db")
        ), patch("app.routers.triage.run_triage", return_value=(triage, metadata)):
            with TestClient(app) as client:
                created = client.post(
                    "/incidents", json={"report_text": "Flood water is blocking the road."}
                )
                self.assertEqual(created.status_code, 201)
                incident_id = created.json()["id"]

                triaged = client.post(f"/incidents/{incident_id}/triage")
                self.assertEqual(triaged.status_code, 200)
                self.assertEqual(triaged.json()["source_mode"], "agnes_live")

                reviewed = client.post(
                    f"/incidents/{incident_id}/review",
                    json={
                        "action": "approve",
                        "location_node_id": osm_test_node(),
                        "active_closure_ids": [],
                        "note": "Coordinator verified the report.",
                    },
                )
                self.assertEqual(reviewed.status_code, 200, reviewed.text)
                self.assertEqual(reviewed.json()["status"], "approved")

                planned = client.post(f"/incidents/{incident_id}/plan")
                self.assertEqual(planned.status_code, 200, planned.text)
                self.assertEqual(planned.json()["incident_id"], incident_id)

                detail = client.get(f"/incidents/{incident_id}")
                self.assertEqual(detail.json()["status"], "planned")
                self.assertEqual(detail.json()["triage_suggestion"]["source_mode"], "agnes_live")
                self.assertIsNotNone(detail.json()["route_plan"])

                audit = client.get(f"/incidents/{incident_id}/audit")
                self.assertEqual(audit.status_code, 200)
                self.assertEqual(len(audit.json()), 3)

    def test_offline_custom_report_is_labeled_then_requires_human_resolution(self) -> None:
        with tempfile.TemporaryDirectory() as directory, patch(
            "app.db.DB_PATH", str(Path(directory) / "offline.db")
        ), patch("app.services.agnes_client.USE_CACHED_AGNES", True):
            with TestClient(app) as client:
                created = client.post(
                    "/incidents",
                    json={"report_text": "Floodwater is covering the road near Bellandur."},
                )
                incident_id = created.json()["id"]
                triaged = client.post(f"/incidents/{incident_id}/triage")

                self.assertEqual(triaged.status_code, 200)
                self.assertEqual(triaged.json()["source_mode"], "rule_fallback")
                self.assertEqual(triaged.json()["parsed"]["severity"], "unknown")
                self.assertEqual(triaged.json()["parsed"]["confidence"], 0)
                self.assertEqual(
                    client.get(f"/incidents/{incident_id}").json()["triage_suggestion"]["source_mode"],
                    "rule_fallback",
                )

                blocked_approval = client.post(
                    f"/incidents/{incident_id}/review",
                    json={
                        "action": "approve",
                        "location_node_id": osm_test_node(),
                        "active_closure_ids": [],
                        "note": "Review unresolved fallback",
                    },
                )
                self.assertEqual(blocked_approval.status_code, 422)

                resolved = client.post(
                    f"/incidents/{incident_id}/review",
                    json={
                        "action": "revise",
                        "revised_triage": {
                            "hazard_type": "flood",
                            "severity": "high",
                            "location_text": "Bellandur Junction",
                            "road_blocked": True,
                            "blocked_roads": [],
                            "supporting_quote": "Floodwater is covering the road",
                            "confidence": 0.5,
                            "uncertain_fields": [],
                        },
                        "location_node_id": osm_test_node(),
                        "active_closure_ids": [],
                        "note": "Coordinator resolved the fallback manually.",
                    },
                )
                self.assertEqual(resolved.status_code, 200, resolved.text)
                self.assertEqual(
                    client.post(f"/incidents/{incident_id}/plan").status_code, 200
                )


if __name__ == "__main__":
    unittest.main()
