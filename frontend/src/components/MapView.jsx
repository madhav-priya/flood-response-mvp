import { Fragment } from "react";
import L from "leaflet";
import {
  Circle,
  MapContainer,
  Marker,
  Polyline,
  TileLayer,
  Tooltip,
  ZoomControl,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";

function routePositions(route) {
  return Array.isArray(route?.coordinates) ? route.coordinates : [];
}

function pointAtMidpoint(positions) {
  if (!Array.isArray(positions) || positions.length < 2) return null;
  const middle = Math.floor(positions.length / 2);
  return positions[middle];
}

function routeLabel(title, subtitle, accent) {
  return L.divIcon({
    className: "map-callout-marker",
    html: `<div class="map-callout" style="border-color:${accent}"><strong>${title}</strong><span>${subtitle}</span></div>`,
    iconSize: [176, 48],
    iconAnchor: [88, 24],
  });
}

function markerIcon(className, label) {
  return L.divIcon({
    className: `custom-map-marker ${className}`,
    html: `<span>${label}</span>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function MapView({
  graph,
  plan,
  incidentId,
  incidentNodeId,
  activeClosureIds = [],
  routeMode = "both",
  unitId,
  zoneName,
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
  const closurePositions = routePositions(closureRoute);
  const baselinePositions = routePositions(baselineRoute);
  const baseNodeId = closureRoute?.node_ids?.[0] || baselineRoute?.node_ids?.[0] || null;
  const incidentNode =
    incidentNodeId ||
    closureRoute?.node_ids?.at(-1) ||
    baselineRoute?.node_ids?.at(-1);
  const showClosure = routeMode === "closure" || routeMode === "both";
  const showBaseline = routeMode === "baseline" || routeMode === "both";
  const incidentNodeData = incidentNode ? nodeById.get(incidentNode) : null;
  const unitNodeData = baseNodeId ? nodeById.get(baseNodeId) : null;
  const incidentLabel = incidentId ? `INC-${String(incidentId).replace(/^INC-/i, "")}` : "INCIDENT";
  const closureEdges = edges.filter((edge) => closed.has(edge.id));

  return (
    <div className="map-frame">
      <MapContainer center={center} zoom={13} scrollWheelZoom zoomControl={false} className="map-canvas">
        <TileLayer
          attribution="&copy; OpenStreetMap contributors &copy; CARTO"
          url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
          subdomains="abcd"
          maxZoom={20}
        />
        <ZoomControl position="bottomright" />

        {closureEdges.map((edge) => {
          const from = nodeById.get(edge.from);
          const to = nodeById.get(edge.to);
          if (!from || !to) return null;
          const positions = [[from.lat, from.lng], [to.lat, to.lng]];
          const midpoint = pointAtMidpoint(positions);
          const roadName = edge.road_name || edge.id;
          return (
            <Fragment key={`closed-${edge.id}`}>
              <Circle
                center={midpoint}
                radius={75}
                pathOptions={{
                  color: "#1A73E8",
                  fillColor: "#1A73E8",
                  fillOpacity: 0.3,
                  opacity: 0.9,
                  weight: 2,
                  dashArray: "6 6",
                }}
              />
              <Polyline
                positions={positions}
                pathOptions={{ color: "#FF3B5C", weight: 9, opacity: 0.96, lineCap: "round", lineJoin: "round" }}
              >
                <Tooltip sticky>{roadName} · closed ({edge.id})</Tooltip>
              </Polyline>
              <Polyline
                positions={positions}
                pathOptions={{ color: "#FFFFFF", weight: 2, opacity: 0.95, dashArray: "6 6", lineCap: "round" }}
              />
              <Marker
                position={midpoint}
                icon={L.divIcon({
                  className: "closure-no-entry",
                  html: '<span aria-hidden="true"></span>',
                  iconSize: [24, 24],
                  iconAnchor: [12, 12],
                })}
              >
                <Tooltip permanent direction="top" offset={[0, -12]}>
                  <div className="map-tooltip-card road-tooltip"><strong>ROAD CLOSED</strong><span>{roadName}</span></div>
                </Tooltip>
              </Marker>
            </Fragment>
          );
        })}

        {showBaseline && baselinePositions.length > 1 && (
          <>
            <Polyline
              positions={baselinePositions}
              pathOptions={{ color: "#04101E", weight: 8, opacity: 1, lineCap: "round", lineJoin: "round" }}
            />
            <Polyline
              positions={baselinePositions}
              pathOptions={{ color: "#FFC53D", weight: 4, opacity: 1, dashArray: "9 7", lineCap: "round", lineJoin: "round" }}
            >
              <Tooltip sticky>Standard route</Tooltip>
            </Polyline>
            <Marker
              position={pointAtMidpoint(baselinePositions)}
              icon={routeLabel(
                "STANDARD",
                `${baselineRoute?.eta_minutes == null ? "ETA unavailable" : `${Number(baselineRoute.eta_minutes).toFixed(1)} min`}${baselineRoute?.closed_edges_crossed?.length ? " · passes flood" : ""}`,
                "#FFC53D",
              )}
              interactive={false}
            />
          </>
        )}

        {showClosure && closurePositions.length > 1 && (
          <>
            <Polyline
              positions={closurePositions}
              pathOptions={{ color: "#04101E", weight: 12, opacity: 1, lineCap: "round", lineJoin: "round" }}
            />
            <Polyline
              positions={closurePositions}
              pathOptions={{ color: "#3EE6FF", weight: 7, opacity: 1, lineCap: "round", lineJoin: "round", className: "recommended-route-glow" }}
            >
              <Tooltip sticky>Recommended route</Tooltip>
            </Polyline>
            <Marker
              position={pointAtMidpoint(closurePositions)}
              icon={routeLabel(
                "RECOMMENDED",
                `${closureRoute?.eta_minutes == null ? "ETA unavailable" : `${Number(closureRoute.eta_minutes).toFixed(1)} min`}, avoids flood`,
                "#3EE6FF",
              )}
              interactive={false}
            />
          </>
        )}

        {incidentNodeData && (
          <Marker
            position={[incidentNodeData.lat, incidentNodeData.lng]}
            icon={markerIcon("incident-map-marker", "!")}
          >
            <Tooltip permanent direction="right" offset={[18, 0]}>
              <div className="map-tooltip-card incident-tooltip"><strong>INCIDENT</strong><span>{incidentLabel} · {incidentNodeData.name}</span></div>
            </Tooltip>
          </Marker>
        )}
        {unitNodeData && unitId && (
          <Marker
            position={[unitNodeData.lat, unitNodeData.lng]}
            icon={markerIcon("unit-map-marker", escapeHtml(unitId))}
          >
            <Tooltip permanent direction="right" offset={[18, 0]}>
              <div className="map-tooltip-card unit-tooltip"><strong>START</strong><span>Unit {unitId} base</span></div>
            </Tooltip>
          </Marker>
        )}
      </MapContainer>
      <div className="map-label">GRAPH-BASED SIMULATION | {zoneName || graph?.zone_name || "Response zone"}</div>
    </div>
  );
}

export default MapView;
