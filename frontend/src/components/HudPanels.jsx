import { NavLink } from "react-router-dom";

export function HudNavigation({ incidentId }) {
  return (
    <nav className="hud-nav" aria-label="Workspace navigation">
      <NavLink to="/" end>Incidents</NavLink>
      <NavLink to="/evaluation">Evaluation</NavLink>
      {incidentId && <NavLink to={`/incident/${encodeURIComponent(incidentId)}/audit`}>Audit</NavLink>}
    </nav>
  );
}

export function IncidentQueuePanel({ incidents = [], activeIncidentId, closureCount = 0 }) {
  const rows = activeIncidentId
    ? incidents.filter((incident) => incident.id === activeIncidentId)
    : incidents;
  const active = rows[0];
  const status = active?.status || "new";
  const triaged = status !== "new";
  const approved = status === "approved" || status === "planned";
  const rejected = status === "rejected";
  const planned = status === "planned";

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
                  <strong>{incident.id}</strong>
                  <small>{incident.scenario_id || "Custom report"}</small>
                </span>
                <b className={`queue-status status-${incident.status}`}>{incident.status}</b>
              </NavLink>
            ))}
          </div>
        ) : (
          <p className="hud-empty">No incidents available.</p>
        )}
      </section>
      <section className="hud-section poll-panel">
        <h2>GO / NO-GO POLL</h2>
        <div className="poll-row"><span>Report intake</span><b className="poll-go">GO</b></div>
        <div className="poll-row"><span>Agnes triage</span><b className={triaged ? "poll-go" : "poll-pending"}>{triaged ? "GO" : "PENDING"}</b></div>
        <div className="poll-row"><span>Coordinator review</span><b className={rejected ? "poll-nogo" : approved ? "poll-go" : "poll-pending"}>{rejected ? "NO-GO" : approved ? "GO" : "HOLD"}</b></div>
        <div className="poll-row"><span>Route plan</span><b className={planned ? "poll-go" : "poll-pending"}>{planned ? "GO" : "PENDING"}</b></div>
        <div className="poll-row"><span>Road closures</span><b className="poll-nogo">{closureCount} ACTIVE</b></div>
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
