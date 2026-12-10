import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { createIncident, getScenarios, listIncidents } from "../api/client.js";

function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleString();
}

function IncidentQueue() {
  const [incidents, setIncidents] = useState([]);
  const [scenarios, setScenarios] = useState([]);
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
    Promise.all([listIncidents(), getScenarios()])
      .then(([incidentRows, scenarioRows]) => {
        if (!active) return;
        setIncidents(incidentRows);
        setScenarios(scenarioRows);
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
    <div className="page-shell">
      <div className="page-heading">
        <div>
          <div className="eyebrow">Operations desk</div>
          <h1>Incident queue</h1>
          <p>Review incoming reports and coordinate a simulated response.</p>
        </div>
        <div className="heading-stat">
          <strong>{incidents.length}</strong>
          <span>total reports</span>
        </div>
      </div>

      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {success && <div className="alert alert-success" role="status">{success}</div>}

      <section className="card report-card">
        <div className="section-heading">
          <div>
            <div className="eyebrow">New report</div>
            <h2>Submit an incident</h2>
          </div>
          <span className="section-icon" aria-hidden="true">＋</span>
        </div>
        <form onSubmit={handleSubmit}>
          <label htmlFor="scenario-select">Start from a synthetic scenario</label>
          <select id="scenario-select" value={selectedScenario} onChange={chooseScenario}>
            <option value="">Choose a scenario or enter a new report</option>
            {scenarios.map((scenario) => (
              <option key={scenario.id} value={scenario.id}>
                {scenario.id} · {scenario.report_text.slice(0, 76)}{scenario.report_text.length > 76 ? "…" : ""}
              </option>
            ))}
          </select>
          <label htmlFor="report-text">Report text</label>
          <textarea
            id="report-text"
            rows="4"
            value={reportText}
            onChange={(event) => setReportText(event.target.value)}
            placeholder="Describe the reported hazard and location. The AI only extracts report details; it does not generate routes or coordinates."
          />
          {selected && <p className="helper-text">This synthetic report is linked to {selected.scenario_id} for its closure data.</p>}
          <div className="form-actions">
            <span className="helper-text">Use text reports only. Do not include personal or sensitive details.</span>
            <button className="button button-primary" type="submit" disabled={submitting || !reportText.trim()}>
              {submitting ? <><span className="spinner" />Submitting…</> : "Submit report"}
            </button>
          </div>
        </form>
      </section>

      <section className="queue-section">
        <div className="section-heading queue-heading">
          <div>
            <div className="eyebrow">Active work</div>
            <h2>Recent incidents</h2>
          </div>
          <button className="button button-secondary button-compact" onClick={() => setRefreshKey((key) => key + 1)} disabled={loading}>
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="card state-card"><span className="spinner" />Loading incident queue…</div>
        ) : incidents.length === 0 ? (
          <div className="card empty-state">
            <span className="empty-icon">◎</span>
            <h3>No incidents yet</h3>
            <p>Submit a synthetic scenario or enter a report to get started.</p>
          </div>
        ) : (
          <div className="incident-list">
            {incidents.map((incident) => (
              <Link className="incident-row card" to={`/incident/${encodeURIComponent(incident.id)}`} key={incident.id}>
                <div className="incident-row-main">
                  <span className="incident-reference">{incident.scenario_id || "CUSTOM REPORT"}</span>
                  <h3>{incident.report_text}</h3>
                  <span className="incident-date">Received {formatDate(incident.created_at)}</span>
                </div>
                <div className="incident-row-meta">
                  <span className={`status-badge status-${incident.status}`}>{incident.status}</span>
                  <span className="row-arrow" aria-hidden="true">→</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default IncidentQueue;
