import json
from difflib import SequenceMatcher
from functools import lru_cache
from pathlib import Path
from typing import Any

import networkx as nx

DATA_DIR = Path(__file__).resolve().parents[2] / "data"
LOCATION_MATCH_THRESHOLD = 0.55
ASSUMPTIONS = [
    "Graph-based simulation, no real dispatch",
    "Travel time = length / assumed speed",
    "Closures are synthetic scenario data",
]


@lru_cache(maxsize=1)
def load_graph() -> nx.MultiDiGraph:
    """Load and cache the synthetic bidirectional road network."""
    graph_data = json.loads((DATA_DIR / "road_graph.json").read_text(encoding="utf-8"))
    graph = nx.MultiDiGraph(
        zone_name=graph_data.get("zone_name", ""),
        disclaimer=graph_data.get("disclaimer", ""),
    )
    for node in graph_data.get("nodes", []):
        graph.add_node(
            node["id"],
            name=node["name"],
            aliases=node.get("aliases", []),
            lat=float(node["lat"]),
            lng=float(node["lng"]),
            type=node.get("type", "junction"),
        )

    for edge in graph_data.get("edges", []):
        speed = float(edge["speed_kmph"])
        if speed <= 0:
            raise ValueError(f"Edge {edge['id']} must have a positive speed.")
        length = float(edge["length_m"])
        travel_time = length / (speed * 1000 / 60)
        attributes = {
            "id": edge["id"],
            "road_name": edge["road_name"],
            "length_m": length,
            "speed_kmph": speed,
            "weight": travel_time,
        }
        source = edge["from"]
        target = edge["to"]
        graph.add_edge(source, target, key=edge["id"], **attributes)
        if edge.get("bidirectional", True):
            graph.add_edge(target, source, key=edge["id"], **attributes)
    return graph


def _load_units() -> list[dict[str, Any]]:
    """Load response unit fixtures in their declared order."""
    value = json.loads((DATA_DIR / "units.json").read_text(encoding="utf-8"))
    if not isinstance(value, list):
        raise ValueError("Units fixture must contain a JSON list.")
    return [unit for unit in value if isinstance(unit, dict)]


def _load_closures() -> dict[str, list[str]]:
    """Load scenario-to-closed-edge fixtures."""
    value = json.loads((DATA_DIR / "closures.json").read_text(encoding="utf-8"))
    if not isinstance(value, dict):
        raise ValueError("Closures fixture must be an object keyed by scenario_id.")
    return {
        str(scenario_id): [str(edge_id) for edge_id in edge_ids]
        for scenario_id, edge_ids in value.items()
        if isinstance(edge_ids, list)
    }


def _normalize_location(value: str) -> str:
    """Normalize a place string for deterministic comparisons."""
    return " ".join(
        "".join(character.casefold() if character.isalnum() else " " for character in value)
        .split()
    )


def match_location(location_text: str) -> tuple[str | None, float]:
    """Match report location text to a named graph node and return its score."""
    query = _normalize_location(location_text)
    if not query:
        return None, 0.0

    best_node_id: str | None = None
    best_score = 0.0
    for node_id, attributes in load_graph().nodes(data=True):
        candidates = [attributes.get("name", ""), *attributes.get("aliases", [])]
        for candidate in candidates:
            normalized = _normalize_location(str(candidate))
            if not normalized:
                continue
            if query == normalized:
                score = 1.0
            elif normalized in query:
                score = 0.9 + 0.1 * (len(normalized) / len(query))
            elif query in normalized:
                score = 0.8 * (len(query) / len(normalized))
            else:
                score = SequenceMatcher(None, query, normalized).ratio()
            if score > best_score:
                best_node_id = str(node_id)
                best_score = score

    if best_score < LOCATION_MATCH_THRESHOLD:
        return None, best_score
    return best_node_id, best_score


def _graph_without_closures(
    graph: nx.MultiDiGraph, closed_edge_ids: set[str]
) -> nx.MultiDiGraph:
    """Copy the graph and remove both directions of every active closure."""
    result = graph.copy()
    removals = [
        (source, target, key)
        for source, target, key, attributes in result.edges(keys=True, data=True)
        if attributes.get("id") in closed_edge_ids
    ]
    result.remove_edges_from(removals)
    return result


def _empty_route(error: str) -> dict[str, Any]:
    """Represent an unavailable route without raising a path exception."""
    return {
        "node_ids": [],
        "coordinates": [],
        "eta_minutes": None,
        "distance_m": None,
        "closed_edges_crossed": [],
        "error": error,
    }


def _route_result(
    graph: nx.MultiDiGraph,
    source: str,
    target: str,
    closed_edge_ids: set[str],
) -> dict[str, Any]:
    """Build route geometry and metrics from a NetworkX shortest path."""
    if source not in graph or target not in graph:
        return _empty_route("Route endpoint is not present in the road graph.")
    try:
        node_ids = nx.shortest_path(graph, source, target, weight="weight")
    except (nx.NetworkXNoPath, nx.NodeNotFound):
        return _empty_route("No path exists between the selected unit and location.")

    distance_m = 0.0
    eta_minutes = 0.0
    crossed: list[str] = []
    for start, end in zip(node_ids, node_ids[1:]):
        choices = graph.get_edge_data(start, end)
        if not choices:
            return _empty_route("The selected graph path contains a missing edge.")
        attributes = min(choices.values(), key=lambda edge: edge["weight"])
        distance_m += attributes["length_m"]
        eta_minutes += attributes["weight"]
        edge_id = str(attributes["id"])
        if edge_id in closed_edge_ids:
            crossed.append(edge_id)

    return {
        "node_ids": [str(node_id) for node_id in node_ids],
        "coordinates": [
            [float(graph.nodes[node_id]["lat"]), float(graph.nodes[node_id]["lng"])]
            for node_id in node_ids
        ],
        "eta_minutes": eta_minutes,
        "distance_m": distance_m,
        "closed_edges_crossed": crossed,
        "error": None,
    }


def _travel_time(graph: nx.MultiDiGraph, source: str, target: str) -> float | None:
    """Return shortest travel time, or None when no path is available."""
    if source not in graph or target not in graph:
        return None
    try:
        return float(nx.shortest_path_length(graph, source, target, weight="weight"))
    except (nx.NetworkXNoPath, nx.NodeNotFound):
        return None


def _choose_unit(
    graph: nx.MultiDiGraph,
    baseline_graph: nx.MultiDiGraph,
    location_node_id: str,
    units: list[dict[str, Any]],
) -> tuple[dict[str, Any] | None, bool]:
    """Choose the closest reachable unit, preferring closure-aware travel times."""
    available = sorted(
        (
            unit
            for unit in units
            if unit.get("available") is True
            and isinstance(unit.get("base_node_id"), str)
        ),
        key=lambda unit: str(unit.get("id", "")),
    )
    closure_candidates = [
        (travel_time, str(unit.get("id", "")), unit)
        for unit in available
        if (
            travel_time := _travel_time(
                graph, str(unit["base_node_id"]), location_node_id
            )
        )
        is not None
    ]
    if closure_candidates:
        return min(closure_candidates, key=lambda candidate: (candidate[0], candidate[1]))[2], False

    baseline_candidates = [
        (travel_time, str(unit.get("id", "")), unit)
        for unit in available
        if (
            travel_time := _travel_time(
                baseline_graph, str(unit["base_node_id"]), location_node_id
            )
        )
        is not None
    ]
    if baseline_candidates:
        unit = min(baseline_candidates, key=lambda candidate: (candidate[0], candidate[1]))[2]
        return unit, True
    return (available[0], True) if available else (None, True)


def compute_plan(
    incident: dict[str, Any],
    final_triage: dict[str, Any],
    location_node_id: str | None,
    active_closure_ids: list[str] | None,
) -> dict[str, Any]:
    """Build closure-aware and baseline routes from deterministic graph data."""
    graph = load_graph()
    assumptions = list(ASSUMPTIONS)
    if location_node_id is None:
        location_node_id, score = match_location(
            str(final_triage.get("location_text", ""))
        )
        if location_node_id is None:
            assumptions.append(
                f"Location was not confidently matched to a graph node (score {score:.2f}); coordinator selection is required."
            )
        else:
            assumptions.append(
                f"Location matched deterministically to {location_node_id} (score {score:.2f})."
            )

    scenario_id = incident.get("scenario_id")
    scenario_closures = _load_closures().get(str(scenario_id), [])
    closed_edge_ids = set(
        active_closure_ids if active_closure_ids is not None else scenario_closures
    )
    baseline_graph = graph
    closure_graph = _graph_without_closures(graph, closed_edge_ids)

    if location_node_id is None:
        unavailable = _empty_route("A coordinator must select a graph location node.")
        return {
            "unit_id": None,
            "closure_aware": unavailable,
            "baseline": dict(unavailable),
            "assumptions": assumptions,
        }

    unit, used_baseline_fallback = _choose_unit(
        closure_graph, baseline_graph, location_node_id, _load_units()
    )
    if used_baseline_fallback:
        assumptions.append(
            "No unit was reachable under active closures; baseline reachability was used for comparison."
        )
    if unit is None:
        unavailable = _empty_route("No available response units are configured.")
        return {
            "unit_id": None,
            "closure_aware": unavailable,
            "baseline": dict(unavailable),
            "assumptions": assumptions,
        }

    unit_id = str(unit["id"])
    base_node_id = str(unit["base_node_id"])
    closure_aware = _route_result(
        closure_graph, base_node_id, location_node_id, closed_edge_ids
    )
    baseline = _route_result(
        baseline_graph, base_node_id, location_node_id, closed_edge_ids
    )
    return {
        "unit_id": unit_id,
        "closure_aware": closure_aware,
        "baseline": baseline,
        "assumptions": assumptions,
    }
