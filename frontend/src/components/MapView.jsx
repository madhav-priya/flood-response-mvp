import L from "leaflet";
import {
  CircleMarker,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
} from "react-leaflet";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";
import "leaflet/dist/leaflet.css";

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

const incidentIcon = L.divIcon({
  className: "custom-map-marker incident-map-marker",
  html: "<span>!</span>",
  iconSize: [30, 30],
  iconAnchor: [15, 15],
});
const unitIcon = L.divIcon({
  className: "custom-map-marker unit-map-marker",
  html: "<span>U</span>",
  iconSize: [30, 30],
  iconAnchor: [15, 15],
});

function routePositions(route) {
  return Array.isArray(route?.coordinates) ? route.coordinates : [];
}

function MapView({
  graph,
  plan,
  incidentNodeId,
  activeClosureIds = [],
  routeMode = "both",
}) {
  const nodes = graph?.nodes || [];
  const edges = graph?.edges || [];
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const center = nodes.length
    ? [
        nodes.reduce((sum, node) => sum + Number(node.lat), 0) / nodes.length,
        nodes.reduce((sum, node) => sum + Number(node.lng), 0) / nodes.length,
      ]
    : [12.935, 77.68];
  const closed = new Set(activeClosureIds);
  const closureRoute = plan?.closure_aware;
  const baselineRoute = plan?.baseline;
  const baseNodeId =
    closureRoute?.node_ids?.[0] || baselineRoute?.node_ids?.[0] || null;
  const incidentNode =
    incidentNodeId ||
    closureRoute?.node_ids?.at(-1) ||
    baselineRoute?.node_ids?.at(-1);
  const showClosure = routeMode === "closure" || routeMode === "both";
  const showBaseline = routeMode === "baseline" || routeMode === "both";

  return (
    <div className="map-frame">
      <MapContainer center={center} zoom={13} scrollWheelZoom className="map-canvas">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {edges.map((edge) => {
          if (!closed.has(edge.id)) return null;
          const from = nodeById.get(edge.from);
          const to = nodeById.get(edge.to);
          if (!from || !to) return null;
          return (
            <Polyline
              key={`closed-${edge.id}`}
              positions={[[from.lat, from.lng], [to.lat, to.lng]]}
              pathOptions={{ color: "#c7363c", weight: 7, opacity: 0.9 }}
            >
              <Popup>{edge.road_name} · closed ({edge.id})</Popup>
            </Polyline>
          );
        })}
        {showBaseline && routePositions(baselineRoute).length > 1 && (
          <Polyline
            positions={routePositions(baselineRoute)}
            pathOptions={{ color: "#e58a2b", weight: 5, opacity: 0.9, dashArray: "9 8" }}
          >
            <Popup>Baseline route · ignores closures</Popup>
          </Polyline>
        )}
        {showClosure && routePositions(closureRoute).length > 1 && (
          <Polyline
            positions={routePositions(closureRoute)}
            pathOptions={{ color: "#2878c7", weight: 6, opacity: 0.95 }}
          >
            <Popup>Closure-aware route</Popup>
          </Polyline>
        )}
        {nodes.map((node) => (
          <CircleMarker
            key={node.id}
            center={[node.lat, node.lng]}
            radius={4}
            pathOptions={{ color: "#475569", fillColor: "#fff", fillOpacity: 1, weight: 2 }}
          >
            <Popup>
              <strong>{node.name}</strong><br />
              {node.id}
            </Popup>
          </CircleMarker>
        ))}
        {incidentNode && nodeById.has(incidentNode) && (
          <Marker position={[nodeById.get(incidentNode).lat, nodeById.get(incidentNode).lng]} icon={incidentIcon}>
            <Popup>Incident location · {nodeById.get(incidentNode).name}</Popup>
          </Marker>
        )}
        {baseNodeId && nodeById.has(baseNodeId) && (
          <Marker position={[nodeById.get(baseNodeId).lat, nodeById.get(baseNodeId).lng]} icon={unitIcon}>
            <Popup>Assigned unit base · {nodeById.get(baseNodeId).name}</Popup>
          </Marker>
        )}
      </MapContainer>
      <div className="map-label">Graph-based simulation</div>
      <div className="map-legend" aria-label="Map legend">
        <span><i className="legend-line closed-line" />Closed road</span>
        <span><i className="legend-line closure-line" />Closure-aware</span>
        <span><i className="legend-line baseline-line" />Baseline</span>
      </div>
    </div>
  );
}

export default MapView;
