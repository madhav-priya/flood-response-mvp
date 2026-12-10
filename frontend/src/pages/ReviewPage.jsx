import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  computePlan,
  getGraph,
  getIncident,
  runTriage,
  submitReview,
} from "../api/client.js";
import StepProgress from "../components/StepProgress.jsx";
import TriageCard from "../components/TriageCard.jsx";

const emptyTriage = {
  hazard_type: "other",
  severity: "low",
  location_text: "",
  road_blocked: null,
  blocked_roads: [],
  supporting_quote: "",
  confidence: 0,
  uncertain_fields: [],
};

function normalized(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function suggestNode(locationText, nodes) {
  const query = normalized(locationText);
  if (!query) return "";
  const candidates = nodes.flatMap((node) =>
    [node.name, ...(node.aliases || [])].map((label) => ({
      id: node.id,
      label: normalized(label),
    })),
  );
  const exact = candidates.find((candidate) => candidate.label === query);
  if (exact) return exact.id;

  let best = null;
  for (const candidate of candidates) {
    if (candidate.label.length < 5) continue;
    const queryWords = new Set(query.split(" "));
    const labelWords = new Set(candidate.label.split(" "));
    const shared = [...queryWords].filter((word) => labelWords.has(word)).length;
    const score = shared / Math.max(queryWords.size, labelWords.size);
    if ((!best || score > best.score) && score >= 0.45) best = { id: candidate.id, score };
  }
  return best?.id || "";
}

function scenarioClosures(graph, scenarioId) {
  const value = graph?.closures?.[scenarioId];
  return Array.isArray(value) ? value : [];
}

function routingInfo(review) {
  const final = review?.final_triage || {};
  return final._routing || {};
}

function ReviewPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [incident, setIncident] = useState(null);
  const [graph, setGraph] = useState(null);
  const [form, setForm] = useState(emptyTriage);
  const [locationNodeId, setLocationNodeId] = useState("");
  const [activeClosures, setActiveClosures] = useState([]);
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [triaging, setTriaging] = useState(false);
  const [savingAction, setSavingAction] = useState("");
  const [planning, setPlanning] = useState(false);
  const [error, setError] = useState("");

  async function refreshIncident() {
    const detail = await getIncident(id);
    setIncident(detail);
    return detail;
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    Promise.all([getIncident(id), getGraph()])
      .then(([detail, graphData]) => {
        if (!active) return;
        setIncident(detail);
        setGraph(graphData);
        const parsed = detail.triage_suggestion?.parsed || emptyTriage;
        const final = detail.review?.final_triage || parsed;
        const { _routing, ...triage } = final;
        const routing = _routing || {};
        setForm({ ...emptyTriage, ...triage });
        setLocationNodeId(
          routing.location_node_id || suggestNode(triage.location_text, graphData.nodes || []),
        );
        setActiveClosures(
          Array.isArray(routing.active_closure_ids)
            ? routing.active_closure_ids
            : scenarioClosures(graphData, detail.scenario_id),
        );
        setNote(detail.review?.note || "");
      })
      .catch((loadError) => {
        if (active) setError(loadError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [id]);

  const suggestion = incident?.triage_suggestion?.parsed;
  const uncertainFields = incident?.triage_suggestion?.uncertain_fields || suggestion?.uncertain_fields || [];
  const canReview = incident?.status === "triaged";
  const isApproved = incident?.status === "approved" || incident?.status === "planned";
  const nodes = graph?.nodes || [];
  const edges = graph?.edges || [];

  async function handleTriage() {
    setTriaging(true);
    setError("");
    try {
      await runTriage(id);
      const detail = await refreshIncident();
      const triage = detail.triage_suggestion?.parsed || emptyTriage;
      setForm({ ...emptyTriage, ...triage });
      setLocationNodeId(suggestNode(triage.location_text, nodes));
      setActiveClosures(scenarioClosures(graph, detail.scenario_id));
    } catch (triageError) {
      setError(triageError.message);
    } finally {
      setTriaging(false);
    }
  }

  async function handleReview(action) {
    setSavingAction(action);
    setError("");
    try {
      await submitReview(id, {
        action,
        revised_triage: action === "revise" ? form : null,
        location_node_id: locationNodeId || null,
        active_closure_ids: activeClosures,
        note,
      });
      await refreshIncident();
    } catch (reviewError) {
      setError(reviewError.message);
    } finally {
      setSavingAction("");
    }
  }

  async function handlePlan() {
    setPlanning(true);
    setError("");
    try {
      await computePlan(id);
      navigate(`/incident/${encodeURIComponent(id)}/plan`);
    } catch (planError) {
      setError(planError.message);
      setPlanning(false);
    }
  }

  function toggleClosure(edgeId) {
    setActiveClosures((current) =>
      current.includes(edgeId)
        ? current.filter((value) => value !== edgeId)
        : [...current, edgeId],
    );
  }

  if (loading) {
    return <div className="page-shell"><div className="card state-card"><span className="spinner" />Loading incident…</div></div>;
  }
  if (!incident) {
    return <div className="page-shell"><div className="alert alert-error" role="alert">{error || "Incident could not be loaded."}</div><Link to="/">Back to incident queue</Link></div>;
  }

  return (
    <div className="page-shell">
      <div className="breadcrumbs"><Link to="/">Incidents</Link><span>/</span><span>Review report</span></div>
      <div className="page-heading review-page-heading">
        <div>
          <div className="eyebrow">{incident.scenario_id || "Custom report"} · Coordinator review</div>
          <h1>Incident review</h1>
          <p>Confirm the extracted details before any simulated route is calculated.</p>
        </div>
        <div className="heading-actions">
          <Link className="button button-secondary button-compact" to={`/incident/${encodeURIComponent(id)}/audit`}>View audit</Link>
          <span className={`status-badge status-${incident.status}`}>{incident.status}</span>
        </div>
      </div>
      <StepProgress status={incident.status} />
      {error && <div className="alert alert-error" role="alert">{error}</div>}

      <div className="review-grid">
        <div className="review-column">
          <section className="card report-detail-card">
            <div className="eyebrow">Original report</div>
            <p className="report-quote">{incident.report_text}</p>
            <div className="incident-date">Received {new Date(incident.created_at).toLocaleString()}</div>
          </section>
          {suggestion ? (
            <TriageCard triage={suggestion} uncertainFields={uncertainFields} />
          ) : (
            <section className="card no-triage-card">
              <div className="eyebrow">AI extraction</div>
              <h2>Triage has not been run</h2>
              <p>Run the triage service to extract structured fields from this text report. It does not generate routes or coordinates.</p>
              <button className="button button-primary" onClick={handleTriage} disabled={triaging}>
                {triaging ? <><span className="spinner" />Running triage…</> : "Run triage"}
              </button>
            </section>
          )}
        </div>

        <section className="card coordinator-card">
          <div className="section-heading">
            <div>
              <div className="eyebrow">Coordinator controls</div>
              <h2>Confirm and review</h2>
            </div>
            <span className="approval-mark" aria-hidden="true">✓</span>
          </div>
          {suggestion ? (
            <div className="coordinator-form">
              <TriageCard
                value={form}
                uncertainFields={form.uncertain_fields}
                editable
                onChange={setForm}
              />
              <div className="form-field">
                <label htmlFor="location-node">Confirm incident location on graph</label>
                <select id="location-node" value={locationNodeId} onChange={(event) => setLocationNodeId(event.target.value)}>
                  <option value="">Select a graph node</option>
                  {nodes.map((node) => <option value={node.id} key={node.id}>{node.name} ({node.id})</option>)}
                </select>
                <span className="helper-text">Prefilled using a deterministic text-to-node match. Confirm or change the selection.</span>
              </div>

              <fieldset className="closure-fieldset">
                <legend>Active closed roads</legend>
                <p className="helper-text">Select synthetic closures to remove from the response route.</p>
                <div className="closure-list">
                  {edges.map((edge) => (
                    <label className="closure-option" key={edge.id}>
                      <input type="checkbox" checked={activeClosures.includes(edge.id)} onChange={() => toggleClosure(edge.id)} />
                      <span>{edge.road_name}</span>
                      <small>{edge.id}</small>
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="form-field">
                <label htmlFor="review-note">Coordinator note</label>
                <textarea id="review-note" rows="3" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Add context for this decision" />
              </div>

              {incident.status === "rejected" && (
                <div className="alert alert-warning">This incident was rejected. Its previous decision remains in the audit history.</div>
              )}
              {canReview && (
                <div className="review-actions">
                  <button className="button button-success" onClick={() => handleReview("approve")} disabled={Boolean(savingAction) || !locationNodeId}>
                    {savingAction === "approve" ? "Saving…" : "Approve"}
                  </button>
                  <button className="button button-primary" onClick={() => handleReview("revise")} disabled={Boolean(savingAction) || !locationNodeId}>
                    {savingAction === "revise" ? "Saving…" : "Save revision"}
                  </button>
                  <button className="button button-danger-outline" onClick={() => handleReview("reject")} disabled={Boolean(savingAction)}>
                    {savingAction === "reject" ? "Saving…" : "Reject"}
                  </button>
                </div>
              )}
              {isApproved && (
                <div className="approved-panel">
                  <div className="approved-copy"><strong>Coordinator review complete</strong><span>Route computation uses the confirmed node and active closures.</span></div>
                  <button className="button button-primary" onClick={handlePlan} disabled={planning}>
                    {planning ? <><span className="spinner" />Computing…</> : "Compute simulated route"}
                  </button>
                </div>
              )}
              {!canReview && !isApproved && incident.status === "new" && (
                <p className="helper-text">Run triage before submitting a review.</p>
              )}
            </div>
          ) : (
            <div className="empty-inline">
              <p>The coordinator form becomes available after triage completes.</p>
              <button className="button button-primary" onClick={handleTriage} disabled={triaging}>
                {triaging ? <><span className="spinner" />Running triage…</> : "Run triage"}
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default ReviewPage;
