import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { computePlan, getGraph, getIncident } from "../api/client.js";
import { IncidentQueuePanel, RouteSummaryPanel } from "../components/HudPanels.jsx";
import MapView from "../components/MapView.jsx";
import RouteToggle from "../components/RouteToggle.jsx";

function formatMinutes(value) {
  return value == null ? "Unavailable" : `${Number(value).toFixed(1)} min`;
}

function formatDistance(value) {
  if (value == null) return "Unavailable";
  const meters = Number(value);
  return meters >= 1000 ? `${(meters / 1000).toFixed(2)} km` : `${Math.round(meters)} m`;
}

function PlanPage() {
  const { id } = useParams();
  const [incident, setIncident] = useState(null);
  const [graph, setGraph] = useState(null);
  const [plan, setPlan] = useState(null);
  const [routeMode, setRouteMode] = useState("both");
  const [loading, setLoading] = useState(true);
  const [computing, setComputing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([getIncident(id), getGraph()])
      .then(([detail, graphData]) => {
        if (!active) return;
        setIncident(detail);
        setGraph(graphData);
        setPlan(detail.route_plan);
      })
      .catch((loadError) => {
        if (active) setError(loadError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [id]);

  async function handleCompute() {
    setComputing(true);
    setError("");
    try {
      setPlan(await computePlan(id));
    } catch (computeError) {
      setError(computeError.message);
    } finally {
      setComputing(false);
    }
  }

  if (loading) return <div className="map-workspace"><div className="hud map-state"><span className="spinner" />Loading route plan…</div></div>;
  if (!incident) {
    return (
      <div className="map-workspace">
        <div className="hud map-state map-error" role="alert">{error || "Incident could not be loaded."}</div>
        <Link className="hud map-back-link" to="/">Back to incident queue</Link>
      </div>
    );
  }

  const routePlan = plan || incident.route_plan;
  const routing = incident.review?.final_triage?._routing || {};
  const closureIds = Array.isArray(routing.active_closure_ids)
    ? routing.active_closure_ids
    : graph?.closures?.[incident.scenario_id] || [];
  const baseline = routePlan?.baseline;
  const closureAware = routePlan?.closure_aware;
  const crossed = baseline?.closed_edges_crossed || [];
  const edgesById = new Map((graph?.edges || []).map((edge) => [edge.id, edge]));

  return (
    <div className="map-workspace plan-workspace">
      <div className="map-stage" aria-label="Route comparison map">
        <MapView
          graph={graph}
          plan={routePlan}
          incidentId={incident.id}
          incidentNodeId={routing.location_node_id}
          activeClosureIds={closureIds}
          routeMode={routeMode}
          unitId={routePlan?.unit_id}
          zoneName={graph?.zone_name}
        />
      </div>

      <IncidentQueuePanel
        incidents={[incident]}
        activeIncidentId={incident.id}
        closureCount={closureIds.length}
      />

      <aside className="hud hud-right route-panel">
        <section className="hud-section">
          <div className="panel-heading">
            <h2>ROUTE PLAN</h2>
            {routePlan && <span className={`status-badge status-${incident.status}`}>{incident.status}</span>}
          </div>
          {error && <div className="hud-message hud-error" role="alert">{error}</div>}
          <RouteToggle value={routeMode} onChange={setRouteMode} />
          {!routePlan ? (
            <div className="hud-empty">
              <p>{incident.status === "approved" ? "Compute a simulated route from the approved details." : "This incident must be approved before routing."}</p>
              {incident.status === "approved" && (
                <button className="button button-primary full-width" onClick={handleCompute} disabled={computing}>
                  {computing ? <><span className="spinner" />Computing…</> : "COMPUTE ROUTE"}
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="unit-summary">
                <span>ASSIGNED RESPONSE UNIT</span>
                <strong>{routePlan.unit_id || "No unit assigned"}</strong>
              </div>
              <div className="route-detail-card">
                <h3>RECOMMENDED</h3>
                {closureAware?.error && <p className="hud-error">{closureAware.error}</p>}
                <dl>
                  <div><dt>ETA</dt><dd>{formatMinutes(closureAware?.eta_minutes)}</dd></div>
                  <div><dt>Distance</dt><dd>{formatDistance(closureAware?.distance_m)}</dd></div>
                </dl>
                <p className="route-good">Avoids all selected closures</p>
              </div>
              <div className="route-detail-card baseline-card">
                <h3>STANDARD</h3>
                {baseline?.error && <p className="hud-error">{baseline.error}</p>}
                <dl>
                  <div><dt>ETA</dt><dd>{formatMinutes(baseline?.eta_minutes)}</dd></div>
                  <div><dt>Distance</dt><dd>{formatDistance(baseline?.distance_m)}</dd></div>
                </dl>
                {crossed.length > 0 ? (
                  <div className="crossed-list">
                    <strong>CROSSES {crossed.length} CLOSED ROAD{crossed.length === 1 ? "" : "S"}</strong>
                    <ul>{crossed.map((edgeId) => <li key={edgeId}>{edgesById.get(edgeId)?.road_name || edgeId}</li>)}</ul>
                  </div>
                ) : <p className="route-good">No active closures crossed</p>}
              </div>
              <section className="assumptions">
                <h3>SIMULATION ASSUMPTIONS</h3>
                <ul>{(routePlan.assumptions || []).map((assumption) => <li key={assumption}>{assumption}</li>)}</ul>
              </section>
            </>
          )}
        </section>
      </aside>

      <RouteSummaryPanel plan={routePlan} crossedCount={crossed.length} />
    </div>
  );
}

export default PlanPage;
