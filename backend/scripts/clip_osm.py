"""Create a bounded Bengaluru driving graph from a Geofabrik OSM PBF."""
import json
import networkx as nx
from pathlib import Path

import osmium

ROOT = Path(__file__).resolve().parents[1]
PBF = ROOT / "data" / "southern-zone.osm.pbf"
OUT = ROOT / "data" / "road_graph_osm.json"
WEST, SOUTH, EAST, NORTH = 77.65, 12.915, 77.72, 12.955
DRIVABLE = {"motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street", "service", "road", "motorway_link", "trunk_link", "primary_link", "secondary_link", "tertiary_link"}


class RoadHandler(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.nodes = {}
        self.edges = []

    def way(self, way):
        tags = dict(way.tags)
        if tags.get("highway") not in DRIVABLE or tags.get("access") in {"no", "private"}:
            return
        segment = []
        segments = []
        for node in way.nodes:
            try:
                loc = node.location
                lat, lon = loc.lat, loc.lon
            except (RuntimeError, osmium.InvalidLocationError):
                if len(segment) > 1:
                    segments.append(segment)
                segment = []
                continue
            if not (WEST <= lon <= EAST and SOUTH <= lat <= NORTH):
                if len(segment) > 1:
                    segments.append(segment)
                segment = []
                continue
            ref = str(node.ref)
            segment.append((ref, lat, lon))
            self.nodes[ref] = {"id": ref, "name": tags.get("name", f"Road node {ref}"), "aliases": [], "lat": lat, "lng": lon, "type": "road_node"}
        if len(segment) > 1:
            segments.append(segment)
        if not segments:
            return
        oneway = tags.get("oneway") in {"yes", "1", "true", "-1"} or tags.get("junction") == "roundabout"
        for segment_index, refs in enumerate(segments):
            if tags.get("oneway") == "-1":
                refs.reverse()
            for index, (a, b) in enumerate(zip(refs, refs[1:])):
                length = osmium.geom.haversine_distance(osmium.osm.Location(a[2], a[1]), osmium.osm.Location(b[2], b[1]))
                self.edges.append({"id": f"way-{way.id}-{segment_index}-{index}", "from": a[0], "to": b[0], "road_name": tags.get("name", tags["highway"]), "length_m": length, "speed_kmph": 25, "bidirectional": not oneway})


def main():
    handler = RoadHandler()
    handler.apply_file(str(PBF), locations=True)
    if not handler.nodes or not handler.edges:
        raise SystemExit("No road segments found inside the configured bounding box.")
    graph = nx.MultiDiGraph()
    graph.add_nodes_from(handler.nodes)
    graph.add_edges_from((edge["from"], edge["to"], {"id": edge["id"]}) for edge in handler.edges)
    graph.add_edges_from((edge["to"], edge["from"], {"id": edge["id"]}) for edge in handler.edges if edge["bidirectional"])
    connected = max(nx.weakly_connected_components(graph), key=len)
    nodes = [node for node in handler.nodes.values() if node["id"] in connected]
    edges = [edge for edge in handler.edges if edge["from"] in connected and edge["to"] in connected]
    OUT.write_text(json.dumps({"zone_name": "Bellandur–Marathahalli OSM drive network", "disclaimer": "OpenStreetMap road geometry; assumed 25 km/h speed; closures and response units remain demo data.", "source": "OpenStreetMap contributors via Geofabrik Southern Zone extract", "extract_date": "2026-12-12", "bbox": [WEST, SOUTH, EAST, NORTH], "nodes": nodes, "edges": edges}, ensure_ascii=False), encoding="utf-8")
    print(f"Wrote {OUT}: {len(handler.nodes)} nodes, {len(handler.edges)} segments")


if __name__ == "__main__":
    main()
