import unittest
from unittest.mock import patch

import networkx as nx

from app.services.routing import compute_plan, load_graph


class RoutingTests(unittest.TestCase):
    def setUp(self) -> None:
        load_graph.cache_clear()
        self.incident = {"id": "test-incident", "scenario_id": "test"}
        self.triage = {"location_text": "Kadubeesanahalli Junction"}
        self.graph = nx.MultiDiGraph()
        for node, point in {"A": (12.93, 77.67), "B": (12.94, 77.68), "C": (12.95, 77.69)}.items():
            self.graph.add_node(node, lat=point[0], lng=point[1], name=node, aliases=[])
        self.graph.add_edge("A", "B", key="osm-way-closed", id="osm-way-closed", length_m=10, weight=1)
        self.graph.add_edge("A", "C", key="osm-way-open-1", id="osm-way-open-1", length_m=20, weight=2)
        self.graph.add_edge("C", "B", key="osm-way-open-2", id="osm-way-open-2", length_m=20, weight=2)
        self.unit = {
            "id": "TEST_UNIT",
            "base_node_id": "A",
            "available": True,
        }

    def test_closure_aware_route_never_crosses_closed_edge(self) -> None:
        with patch("app.services.routing.load_graph", return_value=self.graph), patch("app.services.routing._load_units", return_value=[self.unit]):
            plan = compute_plan(
                self.incident,
                self.triage,
                location_node_id="B",
                active_closure_ids=["osm-way-closed"],
            )

        self.assertTrue(plan["closure_aware"]["node_ids"])
        self.assertEqual(plan["closure_aware"]["closed_edges_crossed"], [])

    def test_baseline_route_can_cross_closed_edge(self) -> None:
        with patch("app.services.routing.load_graph", return_value=self.graph), patch("app.services.routing._load_units", return_value=[self.unit]):
            plan = compute_plan(
                self.incident,
                self.triage,
                location_node_id="B",
                active_closure_ids=["osm-way-closed"],
            )

        self.assertIn("osm-way-closed", plan["baseline"]["closed_edges_crossed"])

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
