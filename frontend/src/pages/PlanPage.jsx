import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { computePlan, getGraph, getIncident } from "../api/client.js";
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

  if (loading) return <div className="page-shell"><div className="card state-card"><span className="spinner" />Loading route plan…</div></div>;
  if (!incident) return <div className="page-shell"><div className="alert alert-error" role="alert">{error || "Incident could not be loaded."}</div><Link to="/">Back to incident queue</Link></div>;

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
    <div className="page-shell plan-page">
      <div className="breadcrumbs"><Link to="/">Incidents</Link><span>/</span><Link to={`/incident/${encodeURIComponent(id)}`}>Review</Link><span>/</span><span>Route plan</span></div>
      <div className="page-heading">
        <div>
          <div className="eyebrow">{incident.scenario_id || "Custom report"} · Simulated route</div>
          <h1>Route comparison</h1>
          <p>Deterministic graph routes compare active closures with the unrestricted baseline.</p>
        </div>
        <div className="heading-actions">
          <Link className="button button-secondary button-compact" to={`/incident/${encodeURIComponent(id)}/audit`}>View audit</Link>
          {routePlan && <span className={`status-badge status-${incident.status}`}>{incident.status}</span>}
        </div>
      </div>
      {error && <div className="alert alert-error" role="alert">{error}</div>}

      {!routePlan ? (
        <section className="card empty-state">
          <span className="empty-icon">↗</span>
          <h2>No route plan yet</h2>
          <p>{incident.status === "approved" ? "Compute a simulated route from the coordinator-approved details." : "This incident must be approved before a route can be calculated."}</p>
          {incident.status === "approved" && <button className="button button-primary" onClick={handleCompute} disabled={computing}>{computing ? <><span className="spinner" />Computing…</> : "Compute simulated route"}</button>}
        </section>
      ) : (
        <>
          {crossed.length > 0 && (
            <div className="route-warning" role="status">
              <span className="warning-icon">!</span>
              <strong>Baseline route crosses {crossed.length} closed {crossed.length === 1 ? "road" : "roads"}</strong>
              <span>{crossed.map((edgeId) => edgesById.get(edgeId)?.road_name || edgeId).join(" · ")}</span>
            </div>
          )}
          <div className="plan-layout">
            <section className="card map-card">
              <div className="section-heading map-section-heading">
                <div>
                  <div className="eyebrow">Synthetic road graph</div>
                  <h2>Response area</h2>
                </div>
                <RouteToggle value={routeMode} onChange={setRouteMode} />
              </div>
              <MapView
                graph={graph}
                plan={routePlan}
                incidentNodeId={routing.location_node_id}
                activeClosureIds={closureIds}
                routeMode={routeMode}
              />
            </section>
            <aside className="plan-sidebar">
              <section className="card unit-card">
                <div className="eyebrow">Assigned response unit</div>
                <h2>{routePlan.unit_id || "No unit assigned"}</h2>
                <p>Nearest available unit by closure-aware travel time.</p>
              </section>
              <section className="card route-metric-card">
                <div className="route-metric-heading">
                  <span className="route-color-dot closure-dot" />
                  <h2>Closure-aware</h2>
                </div>
                {closureAware?.error && <p className="route-error">{closureAware.error}</p>}
                <div className="metric-pair">
                  <div><strong>{formatMinutes(closureAware?.eta_minutes)}</strong><span>estimated time</span></div>
                  <div><strong>{formatDistance(closureAware?.distance_m)}</strong><span>distance</span></div>
                </div>
                <p className="route-status-good">Avoids all selected closures</p>
              </section>
              <section className="card route-metric-card baseline-metric-card">
                <div className="route-metric-heading">
                  <span className="route-color-dot baseline-dot" />
                  <h2>Baseline</h2>
                </div>
                {baseline?.error && <p className="route-error">{baseline.error}</p>}
                <div className="metric-pair">
                  <div><strong>{formatMinutes(baseline?.eta_minutes)}</strong><span>estimated time</span></div>
                  <div><strong>{formatDistance(baseline?.distance_m)}</strong><span>distance</span></div>
                </div>
                {crossed.length > 0 ? (
                  <div className="crossed-list">
                    <strong>Crosses {crossed.length} closed {crossed.length === 1 ? "road" : "roads"}</strong>
                    <ul>{crossed.map((edgeId) => <li key={edgeId}>{edgesById.get(edgeId)?.road_name || edgeId} <small>({edgeId})</small></li>)}</ul>
                  </div>
                ) : <p className="route-status-good">No active closures crossed</p>}
              </section>
              <section className="card assumptions-card">
                <h2>Simulation assumptions</h2>
                <ul>{(routePlan.assumptions || []).map((assumption) => <li key={assumption}>{assumption}</li>)}</ul>
              </section>
              <Link className="button button-secondary full-width" to={`/incident/${encodeURIComponent(id)}`}>Back to review</Link>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}

export default PlanPage;
