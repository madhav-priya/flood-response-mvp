import { useEffect, useMemo, useState } from "react";
import { createIncident, getGraph, getScenarios, listIncidents } from "../api/client.js";
import { IncidentQueuePanel } from "../components/HudPanels.jsx";
import MapView from "../components/MapView.jsx";

function IncidentQueue() {
  const [incidents, setIncidents] = useState([]);
  const [scenarios, setScenarios] = useState([]);
  const [graph, setGraph] = useState(null);
  const [selectedScenario, setSelectedScenario] = useState("");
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
    Promise.all([listIncidents(), getScenarios(), getGraph()])
      .then(([incidentRows, scenarioRows, graphData]) => {
        if (!active) return;
        setIncidents(incidentRows);
        setScenarios(scenarioRows);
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

  const selected = useMemo(
    () => scenarios.find((scenario) => scenario.id === selectedScenario),
    [scenarios, selectedScenario],
  );
  const closureIds = useMemo(
    () => [...new Set(Object.values(graph?.closures || {}).flat())],
    [graph],
  );

  function chooseScenario(event) {
    const id = event.target.value;
    setSelectedScenario(id);
    const scenario = scenarios.find((item) => item.id === id);
    setReportText(scenario?.report_text || "");
    setSuccess("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!reportText.trim()) return;
    setSubmitting(true);
    setError("");
    setSuccess("");
    try {
      await createIncident({
        report_text: reportText.trim(),
        scenario_id: selected?.scenario_id || null,
      });
      setReportText("");
      setSelectedScenario("");
      setSuccess("Report submitted and added to the incident queue.");
      setRefreshKey((key) => key + 1);
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="map-workspace">
      <div className="map-stage" aria-label="Synthetic response zone map">
        {loading ? (
          <div className="map-state hud"><span className="spinner" />Loading map data…</div>
        ) : error && !graph ? (
          <div className="map-state hud map-error" role="alert">{error}</div>
        ) : (
          <MapView graph={graph} activeClosureIds={closureIds} routeMode="closure" zoneName={graph?.zone_name} />
        )}
      </div>

      <IncidentQueuePanel incidents={incidents} closureCount={closureIds.length} />

      <aside className="hud hud-right report-panel">
        <section className="hud-section">
          <h2>NEW REPORT</h2>
          {error && <div className="hud-message hud-error" role="alert">{error}</div>}
          {success && <div className="hud-message" role="status">{success}</div>}
          <form onSubmit={handleSubmit}>
            <label htmlFor="scenario-select">Scenario</label>
            <select id="scenario-select" value={selectedScenario} onChange={chooseScenario}>
              <option value="">Choose a synthetic scenario</option>
              {scenarios.map((scenario) => (
                <option key={scenario.id} value={scenario.id}>
                  {scenario.id} · {scenario.report_text.slice(0, 64)}{scenario.report_text.length > 64 ? "…" : ""}
                </option>
              ))}
            </select>
            <label htmlFor="report-text">Report text</label>
            <textarea
              id="report-text"
              rows="7"
              value={reportText}
              onChange={(event) => setReportText(event.target.value)}
              placeholder="Describe the reported hazard and location."
            />
            {selected && <p className="helper-text">Linked to {selected.scenario_id} for closure data.</p>}
            <button className="button button-primary full-width" type="submit" disabled={submitting || !reportText.trim()}>
              {submitting ? <><span className="spinner" />Submitting…</> : "SUBMIT REPORT"}
            </button>
          </form>
        </section>
      </aside>
    </div>
  );
}

export default IncidentQueue;
