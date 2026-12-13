import { useEffect, useState } from "react";
import { createIncident, getGraph, listIncidents } from "../api/client.js";
import { IncidentQueuePanel } from "../components/HudPanels.jsx";
import MapView from "../components/MapView.jsx";

function IncidentQueue() {
  const [incidents, setIncidents] = useState([]);
  const [graph, setGraph] = useState(null);
  const [reportText, setReportText] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    Promise.all([listIncidents(), getGraph()])
      .then(([incidentRows, graphData]) => {
        if (!active) return;
        setIncidents(incidentRows);
        setGraph(graphData);
      })
      .catch((loadError) => {
        if (active) setError(loadError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [refreshKey]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!reportText.trim()) return;
    setSubmitting(true);
    setError("");
    setSuccess("");
    try {
      await createIncident({
        report_text: reportText.trim(),
      });
      setReportText("");
      setSuccess("Report submitted and added to the incident queue.");
      setRefreshKey((key) => key + 1);
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="map-workspace incident-workspace">
      <section className="incident-sidebar">
        <div className="incident-intro">
          <span>RESCUEMIND · BENGALURU</span>
          <h1>Report an incident</h1>
          <p>Describe what happened. Agnes will summarize it for a coordinator to review.</p>
        </div>
        <IncidentQueuePanel incidents={incidents} />
        <aside className="hud report-panel">
          <section className="hud-section">
            <h2>NEW REPORT</h2>
            {error && <div className="hud-message hud-error" role="alert">{error}</div>}
            {success && <div className="hud-message" role="status">{success}</div>}
            <form onSubmit={handleSubmit}>
              <label htmlFor="report-text">What happened and where?</label>
              <textarea
                id="report-text"
                rows="4"
                value={reportText}
                onChange={(event) => setReportText(event.target.value)}
                placeholder="Describe the reported hazard and location."
              />
              <button className="button button-primary full-width" type="submit" disabled={submitting || !reportText.trim()}>
                {submitting ? <><span className="spinner" />Submitting…</> : "CREATE INCIDENT"}
              </button>
            </form>
          </section>
        </aside>
      </section>

      <div className="map-stage" aria-label="OpenStreetMap road network">
        {loading ? (
          <div className="map-state hud"><span className="spinner" />Loading map data…</div>
        ) : error && !graph ? (
          <div className="map-state hud map-error" role="alert">{error}</div>
        ) : (
          <MapView graph={graph} routeMode="closure" zoneName={graph?.zone_name} />
        )}
      </div>

    </div>
  );
}

export default IncidentQueue;
