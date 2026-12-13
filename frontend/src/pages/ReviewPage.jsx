import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  computePlan,
  getGraph,
  getIncident,
  runTriage,
  submitReview,
} from "../api/client.js";
import { IncidentQueuePanel, RouteSummaryPanel } from "../components/HudPanels.jsx";
import MapView from "../components/MapView.jsx";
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

function ReviewPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [incident, setIncident] = useState(null);
  const [graph, setGraph] = useState(null);
  const [form, setForm] = useState(emptyTriage);
  const [locationNodeId, setLocationNodeId] = useState("");
  const [activeClosures, setActiveClosures] = useState([]);
  const [nodeSearch, setNodeSearch] = useState("");
  const [closureSearch, setClosureSearch] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [triaging, setTriaging] = useState(false);
  const [savingAction, setSavingAction] = useState("");
  const [planning, setPlanning] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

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
        setNodeSearch("");
        setLocationNodeId(
          routing.location_node_id || "",
        );
        setActiveClosures(
          Array.isArray(routing.active_closure_ids) ? routing.active_closure_ids : [],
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
  const triageSource = incident?.triage_suggestion?.source_mode;
  const uncertainFields = incident?.triage_suggestion?.uncertain_fields || suggestion?.uncertain_fields || [];
  const canReview = incident?.status === "triaged";
  const nodes = graph?.nodes || [];
  const edges = graph?.edges || [];
  const roadGroups = Array.from(edges.reduce((groups, edge) => {
    const name = (edge.road_name || "Unnamed road").trim();
    if (!groups.has(name)) groups.set(name, { name, ids: [] });
    groups.get(name).ids.push(edge.id);
    return groups;
  }, new Map()).values());
  const nodeQuery = nodeSearch.trim().toLowerCase();
  const filteredNodes = nodeQuery
    ? nodes.filter((node) => `${node.name} ${(node.aliases || []).join(" ")}`.toLowerCase().includes(nodeQuery)).slice(0, 60)
    : [];
  const selectedNode = nodes.find((node) => node.id === locationNodeId);
  const nodeOptions = selectedNode && !filteredNodes.some((node) => node.id === selectedNode.id)
    ? [selectedNode, ...filteredNodes]
    : filteredNodes;
  const filteredRoadGroups = roadGroups.filter((road) => !closureSearch || road.name.toLowerCase().includes(closureSearch.toLowerCase())).slice(0, 80);

  async function handleTriage() {
    setTriaging(true);
    setError("");
    setNotice("");
    try {
      await runTriage(id);
      const detail = await refreshIncident();
      const triage = detail.triage_suggestion?.parsed || emptyTriage;
      setForm({ ...emptyTriage, ...triage });
      setNodeSearch("");
      setLocationNodeId("");
      setActiveClosures([]);
    } catch (triageError) {
      setError(triageError.message);
    } finally {
      setTriaging(false);
    }
  }

  async function handleReview(action) {
    setSavingAction(action);
    setError("");
    setNotice("");
    try {
      await submitReview(id, {
        action,
        revised_triage: action === "revise" ? form : null,
        location_node_id: locationNodeId || null,
        active_closure_ids: activeClosures,
        note,
      });
      const updatedIncident = await refreshIncident();
      if (updatedIncident.status === "approved") setNotice("Review saved. You can now calculate a simulated route.");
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

  function toggleClosure(edgeIds) {
    setActiveClosures((current) =>
      edgeIds.every((edgeId) => current.includes(edgeId))
        ? current.filter((value) => !edgeIds.includes(value))
        : [...new Set([...current, ...edgeIds])],
    );
  }

  if (loading) {
    return <div className="map-workspace"><div className="hud map-state"><span className="spinner" />Loading incident…</div></div>;
  }
  if (!incident) {
    return (
      <div className="map-workspace">
        <div className="hud map-state map-error" role="alert">{error || "Incident could not be loaded."}</div>
        <Link className="hud map-back-link" to="/console">Back to incident queue</Link>
      </div>
    );
  }

  return (
    <div className="map-workspace review-workspace">
      <div className="map-stage" aria-label="Incident review map">
        <MapView
          graph={graph}
          incidentId={incident.id}
          incidentNodeId={locationNodeId}
          activeClosureIds={activeClosures}
          routeMode="closure"
          zoneName={graph?.zone_name}
          onNodeSelect={(node) => {
            if (!node) {
              setError("Click closer to a road on the map, or search for a road name.");
              return;
            }
            setLocationNodeId(node.id);
            setNodeSearch(node.name);
            setError("");
          }}
        />
      </div>

      <div className="review-sidebar">
        <IncidentQueuePanel
          incidents={[incident]}
          activeIncidentId={incident.id}
          closureCount={activeClosures.length}
        />
        <aside className="hud coordinator-panel">
        <section className="hud-section">
          <div className="panel-heading">
          <h2>INCIDENT TRIAGE // COORDINATOR REVIEW</h2>
            <span className={`status-badge status-${incident.status}`}>{incident.status}</span>
          </div>
          {error && <div className="hud-message hud-error" role="alert">{error}</div>}
          {notice && <div className="hud-message" role="status">{notice}</div>}
          {suggestion ? (
            <>
              <details className="secondary-details">
                <summary>View Agnes’s original suggestion</summary>
                <TriageCard
                  triage={suggestion}
                  uncertainFields={uncertainFields}
                  sourceMode={triageSource}
                  sourceError={incident.triage_suggestion?.error}
                />
              </details>
              <TriageCard
                value={form}
                uncertainFields={form.uncertain_fields}
                editable
                onChange={setForm}
              />
              <div className="form-field">
                <label htmlFor="location-search">Incident location on the graph</label>
                <input id="location-search" value={nodeSearch} onChange={(event) => { setNodeSearch(event.target.value); setLocationNodeId(""); setError(""); }} placeholder="Search road names, or click the map" />
                <select id="location-node" value={locationNodeId} onChange={(event) => setLocationNodeId(event.target.value)}>
                  <option value="">{nodeQuery ? "Select a matching graph node" : "Search a road name or click the map"}</option>
                  {nodeOptions.map((node) => <option value={node.id} key={node.id}>{node.name} · {node.lat.toFixed(5)}, {node.lng.toFixed(5)}</option>)}
                </select>
                {nodeQuery && filteredNodes.length === 0 && <small className="hud-error">No named OSM node matches. Click near the incident on the map to select the closest road node.</small>}
                <small>{locationNodeId ? `Selected: ${selectedNode?.name || "Road node"}` : "Search for a road or click within 180 m of a road on the map. Locations snap to OpenStreetMap nodes."}</small>
              </div>
              <details className="secondary-details">
                <summary>Active closed roads</summary>
                <p className="helper-text">Select only roads reported as closed. These are coordinator-entered demo inputs.</p>
                <input aria-label="Filter roads" value={closureSearch} onChange={(event) => setClosureSearch(event.target.value)} placeholder="Search road names" />
                <div className="closure-list">
                  {filteredRoadGroups.map((road) => (
                    <label className="closure-option" key={road.name}>
                      <input type="checkbox" checked={road.ids.every((edgeId) => activeClosures.includes(edgeId))} onChange={() => toggleClosure(road.ids)} />
                      <span>{road.name}</span>
                      <small>{road.ids.length} sections</small>
                    </label>
                  ))}
                </div>
              </details>
              <div className="form-field">
                <label htmlFor="review-note">Coordinator note</label>
                <textarea id="review-note" rows="3" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Add context for this decision" />
              </div>
              {incident.status === "rejected" && (
                <div className="hud-message hud-error">This incident was rejected. Its prior decision remains in the audit history.</div>
              )}
              {canReview && (
                <>
                  <button className="button button-primary full-width" onClick={() => handleReview("revise")} disabled={Boolean(savingAction) || !locationNodeId}>
                    {savingAction === "revise" ? "Saving review…" : "SAVE REVIEW"}
                  </button>
                  <details className="secondary-details">
                    <summary>Other action</summary>
                    <button className="button button-danger-outline full-width" onClick={() => handleReview("reject")} disabled={Boolean(savingAction)}>
                      Mark report as invalid
                    </button>
                  </details>
                </>
              )}
              {incident.status === "approved" && (
                <button className="button button-primary full-width" onClick={handlePlan} disabled={planning}>
                    {planning ? <><span className="spinner" />Computing…</> : "COMPUTE SIMULATED ROUTE"}
                </button>
              )}
              {incident.status === "planned" && (
                <Link className="button button-primary full-width" to={`/incident/${encodeURIComponent(id)}/plan`}>VIEW SIMULATED ROUTE</Link>
              )}
            </>
          ) : (
            <div className="hud-empty">
              <p>Triage has not been run.</p>
              <button className="button button-primary" onClick={handleTriage} disabled={triaging}>
                {triaging ? <><span className="spinner" />Running triage…</> : "RUN TRIAGE"}
              </button>
            </div>
          )}
        </section>
        </aside>
        <RouteSummaryPanel showMetrics={false} />
      </div>
    </div>
  );
}

export default ReviewPage;
