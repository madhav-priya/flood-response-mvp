import { Fragment } from "react";
import L from "leaflet";
import {
  Circle,
  CircleMarker,
  MapContainer,
  Marker,
  Polyline,
  Tooltip,
  useMapEvents,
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

function GraphNodeClickHandler({ nodes, onNodeSelect }) {
  useMapEvents({
    click(event) {
      if (!onNodeSelect) return;
      const { lat, lng } = event.latlng;
      let closest = null;
      let closestMeters = Infinity;
      for (const node of nodes) {
        const north = (Number(node.lat) - lat) * 111_320;
        const east = (Number(node.lng) - lng) * 111_320 * Math.cos((lat * Math.PI) / 180);
        const distance = Math.hypot(north, east);
        if (distance < closestMeters) {
          closest = node;
          closestMeters = distance;
        }
      }
      onNodeSelect(closestMeters <= 180 ? closest : null);
    },
  });
  return null;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

const areaLabels = [
  { name: "BELLANDUR", position: [12.930, 77.678] },
  { name: "KADUBEESANAHALLI", position: [12.935, 77.691] },
  { name: "MARATHAHALLI", position: [12.950, 77.704] },
  { name: "PANATHUR", position: [12.942, 77.702] },
];

function MapView({
  graph,
  plan,
  incidentId,
  incidentNodeId,
  activeClosureIds = [],
  routeMode = "both",
  unitId,
  zoneName,
  variant = "default",
  showIncident = Boolean(incidentId),
  showUnit = Boolean(unitId),
  onNodeSelect,
}) {
  const editorial = variant === "editorial";
  const nodes = graph?.nodes || [];
  const edges = graph?.edges || [];
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const roadPositions = edges.flatMap((edge) => {
    const from = nodeById.get(edge.from);
    const to = nodeById.get(edge.to);
    return from && to ? [[[from.lat, from.lng], [to.lat, to.lng]]] : [];
  });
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
  const closedRoadGroups = Array.from(closureEdges.reduce((groups, edge) => {
    const name = edge.road_name || "Unnamed road";
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(edge);
    return groups;
  }, new Map()).entries());

  return (
    <div className="map-frame">
      <MapContainer center={center} zoom={13} scrollWheelZoom zoomControl={false} className="map-canvas" preferCanvas>
        <ZoomControl position="bottomright" />
        <GraphNodeClickHandler nodes={nodes} onNodeSelect={onNodeSelect} />
        <Polyline positions={roadPositions} pathOptions={{ color: editorial ? "#758077" : "#42627a", weight: editorial ? 1.25 : 2, opacity: editorial ? 0.56 : 0.72 }} />

        {areaLabels.map((area) => (
          <CircleMarker key={area.name} center={area.position} radius={5} pathOptions={{ color: editorial ? "#25282E" : "#04101E", weight: 2, fillColor: editorial ? "#E6C79C" : "#3EE6FF", fillOpacity: 1 }}>
            <Tooltip permanent direction="top" offset={[0, -5]}>
              <span className="map-area-label">{area.name}</span>
            </Tooltip>
          </CircleMarker>
        ))}

        {closedRoadGroups.map(([roadName, roadEdges]) => {
          const positions = roadEdges.flatMap((edge) => {
            const from = nodeById.get(edge.from);
            const to = nodeById.get(edge.to);
            return from && to ? [[[from.lat, from.lng], [to.lat, to.lng]]] : [];
          });
          if (!positions.length) return null;
          const midpoint = positions[Math.floor(positions.length / 2)][0];
          return (
            <Fragment key={`closed-${roadName}`}>
              <Circle
                center={midpoint}
                radius={75}
                pathOptions={{
                  color: editorial ? "#D98A7C" : "#1A73E8",
                  fillColor: editorial ? "#D98A7C" : "#1A73E8",
                  fillOpacity: editorial ? 0.12 : 0.3,
                  opacity: 0.9,
                  weight: editorial ? 1 : 2,
                  dashArray: "6 6",
                }}
              />
              <Polyline positions={positions} pathOptions={{ color: editorial ? "#D98A7C" : "#FF3B5C", weight: editorial ? 5 : 8, opacity: 0.96, lineCap: "round", lineJoin: "round" }}>
                <Tooltip sticky>{roadName} · closed</Tooltip>
              </Polyline>
              {!editorial && <Polyline
                positions={positions}
                pathOptions={{ color: "#FFFFFF", weight: 2, opacity: 0.95, dashArray: "6 6", lineCap: "round" }}
              />}
              <Marker
                position={midpoint}
                icon={L.divIcon({
                  className: "closure-no-entry",
                  html: '<span aria-hidden="true"></span>',
                  iconSize: [24, 24],
                  iconAnchor: [12, 12],
                })}
              >
                {!editorial && <Tooltip permanent direction="top" offset={[0, -12]}>
                  <div className="map-tooltip-card road-tooltip"><strong>ROAD CLOSED</strong><span>{roadName}</span></div>
                </Tooltip>}
              </Marker>
            </Fragment>
          );
        })}

        {showBaseline && baselinePositions.length > 1 && (
          <>
            <Polyline
              positions={baselinePositions}
              pathOptions={{ color: editorial ? "#25282E" : "#04101E", weight: 8, opacity: 1, lineCap: "round", lineJoin: "round" }}
            />
            <Polyline
              positions={baselinePositions}
              pathOptions={{ color: editorial ? "#E6C79C" : "#FFC53D", weight: 3, opacity: 1, dashArray: "9 7", lineCap: "round", lineJoin: "round" }}
            >
              <Tooltip sticky>Standard route</Tooltip>
            </Polyline>
            {!editorial && <Marker
              position={pointAtMidpoint(baselinePositions)}
              icon={routeLabel(
                "STANDARD",
                `${baselineRoute?.eta_minutes == null ? "ETA unavailable" : `${Number(baselineRoute.eta_minutes).toFixed(1)} min`}${baselineRoute?.closed_edges_crossed?.length ? " · passes flood" : ""}`,
                editorial ? "#E6C79C" : "#FFC53D",
              )}
              interactive={false}
            />}
          </>
        )}

        {showClosure && closurePositions.length > 1 && (
          <>
            <Polyline
              positions={closurePositions}
              pathOptions={{ color: editorial ? "#25282E" : "#04101E", weight: 12, opacity: 1, lineCap: "round", lineJoin: "round" }}
            />
            <Polyline
              positions={closurePositions}
              pathOptions={{ color: editorial ? "#8FB399" : "#3EE6FF", weight: 5, opacity: 1, lineCap: "round", lineJoin: "round", className: editorial ? "editorial-route" : "recommended-route-glow" }}
            >
              <Tooltip sticky>Recommended route</Tooltip>
            </Polyline>
            {!editorial && <Marker
              position={pointAtMidpoint(closurePositions)}
              icon={routeLabel(
                "RECOMMENDED",
                `${closureRoute?.eta_minutes == null ? "ETA unavailable" : `${Number(closureRoute.eta_minutes).toFixed(1)} min`}, avoids selected closures`,
                editorial ? "#8FB399" : "#3EE6FF",
              )}
              interactive={false}
            />}
          </>
        )}

        {showIncident && incidentNodeData && (
          <Marker
            position={[incidentNodeData.lat, incidentNodeData.lng]}
            icon={markerIcon("incident-map-marker", "!")}
          >
            {!editorial && <Tooltip permanent direction="right" offset={[18, 0]}>
              <div className="map-tooltip-card incident-tooltip"><strong>INCIDENT</strong><span>{incidentLabel} · {incidentNodeData.name}</span></div>
            </Tooltip>}
          </Marker>
        )}
        {showUnit && unitNodeData && unitId && (
          <Marker
            position={[unitNodeData.lat, unitNodeData.lng]}
            icon={markerIcon("unit-map-marker", escapeHtml(unitId))}
          >
            {!editorial && <Tooltip permanent direction="right" offset={[18, 0]}>
              <div className="map-tooltip-card unit-tooltip"><strong>START</strong><span>Unit {unitId} base</span></div>
            </Tooltip>}
          </Marker>
        )}
      </MapContainer>
      <div className={`map-label${editorial ? " editorial-map-label" : ""}`}>{editorial ? zoneName || graph?.zone_name || "OpenStreetMap network" : `OSM ROAD NETWORK · DEMO CLOSURES / UNITS | ${zoneName || graph?.zone_name || "Response zone"}`}</div>
    </div>
  );
}

export default MapView;
