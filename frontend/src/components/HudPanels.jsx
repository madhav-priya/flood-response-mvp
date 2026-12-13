import { NavLink } from "react-router-dom";

const statusLabels = {
  new: "Needs review",
  triaged: "Ready to review",
  approved: "Review saved",
  planned: "Route planned",
  rejected: "Closed",
};

export function HudNavigation({ incidentId }) {
  return (
    <nav className="hud-nav" aria-label="Workspace navigation">
      <NavLink to="/console" end>Incidents</NavLink>
      <NavLink to="/evaluation">Evaluation</NavLink>
      {incidentId && <NavLink to={`/incident/${encodeURIComponent(incidentId)}/audit`}>Audit</NavLink>}
    </nav>
  );
}

export function IncidentQueuePanel({ incidents = [], activeIncidentId }) {
  const rows = activeIncidentId
    ? incidents.filter((incident) => incident.id === activeIncidentId)
    : incidents;
  return (
    <aside className="hud hud-left">
      <HudNavigation incidentId={activeIncidentId} />
      <section className="hud-section">
        <h2>INCIDENT QUEUE</h2>
        {rows.length ? (
          <div className="incident-queue-list">
            {rows.map((incident) => (
              <NavLink
                className="incident-queue-row"
                key={incident.id}
                to={`/incident/${encodeURIComponent(incident.id)}`}
              >
                <span>
                  <strong>{(incident.report_text || "Incident report").slice(0, 62)}{(incident.report_text || "").length > 62 ? "…" : ""}</strong>
                  <small>{statusLabels[incident.status] || "Open report"}</small>
                </span>
              </NavLink>
            ))}
          </div>
        ) : (
          <p className="hud-empty">No reports yet. Create one below.</p>
        )}
      </section>
    </aside>
  );
}

export function RouteSummaryPanel({ plan, crossedCount = 0, showMetrics = true }) {
  return (
    <aside className={`hud hud-bottom${showMetrics ? "" : " legend-only"}`}>
      {showMetrics && (
        <div className="route-summary-stats">
          <div>
            <span>RECOMMENDED</span>
            <strong className="recommended-stat">{plan?.closure_aware?.eta_minutes == null ? "—" : `${Number(plan.closure_aware.eta_minutes).toFixed(1)} min`}</strong>
          </div>
          <div>
            <span>STANDARD</span>
            <strong className="standard-stat">{plan?.baseline?.eta_minutes == null ? "—" : `${Number(plan.baseline.eta_minutes).toFixed(1)} min`}</strong>
          </div>
          {crossedCount > 0 && <b className="closed-road-tag">CROSSES {crossedCount} CLOSED ROAD{crossedCount === 1 ? "" : "S"}</b>}
        </div>
      )}
      <div className="hud-legend" aria-label="Map legend">
        <span><i className="legend-line closed-line" />Closed road</span>
        <span><i className="legend-line closure-line" />Recommended route</span>
        <span><i className="legend-line baseline-line" />Standard route</span>
      </div>
    </aside>
  );
}
