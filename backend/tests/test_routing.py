import unittest
from unittest.mock import patch

import networkx as nx

from app.services.routing import compute_plan, load_graph


class RoutingTests(unittest.TestCase):
    def setUp(self) -> None:
        load_graph.cache_clear()
        self.incident = {"id": "test-incident", "scenario_id": "test"}
        self.triage = {"location_text": "Kadubeesanahalli Junction"}
        self.unit = {
            "id": "TEST_UNIT",
            "base_node_id": "N11",
            "available": True,
        }

    def test_closure_aware_route_never_crosses_closed_edge(self) -> None:
        with patch("app.services.routing._load_units", return_value=[self.unit]):
            plan = compute_plan(
                self.incident,
                self.triage,
                location_node_id="N12",
                active_closure_ids=["E10"],
            )

        self.assertTrue(plan["closure_aware"]["node_ids"])
        self.assertEqual(plan["closure_aware"]["closed_edges_crossed"], [])

    def test_baseline_route_can_cross_closed_edge(self) -> None:
        with patch("app.services.routing._load_units", return_value=[self.unit]):
            plan = compute_plan(
                self.incident,
                self.triage,
                location_node_id="N12",
                active_closure_ids=["E10"],
            )

        self.assertIn("E10", plan["baseline"]["closed_edges_crossed"])

    def test_no_path_returns_an_explicit_unavailable_route(self) -> None:
        graph = nx.MultiDiGraph()
        graph.add_node("BASE", lat=12.93, lng=77.67)
        graph.add_node("DESTINATION", lat=12.94, lng=77.68)
        unit = {
            "id": "ISOLATED_UNIT",
            "base_node_id": "BASE",
            "available": True,
        }
        with (
            patch("app.services.routing.load_graph", return_value=graph),
            patch("app.services.routing._load_units", return_value=[unit]),
        ):
            plan = compute_plan(
                self.incident,
                self.triage,
                location_node_id="DESTINATION",
                active_closure_ids=[],
            )

        self.assertEqual(plan["unit_id"], "ISOLATED_UNIT")
        self.assertEqual(plan["closure_aware"]["node_ids"], [])
        self.assertIsNone(plan["closure_aware"]["eta_minutes"])
        self.assertIn("No path", plan["closure_aware"]["error"])


if __name__ == "__main__":
    unittest.main()
