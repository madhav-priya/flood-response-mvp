import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getAudit, getIncident } from "../api/client.js";
import { HudNavigation } from "../components/HudPanels.jsx";

function displayValue(value) {
  if (value === null || value === undefined) return "No value recorded";
  return typeof value === "string" ? value : JSON.stringify(value, null, 2);
}

function changedFields(before, after) {
  if (!before || !after || typeof before !== "object" || typeof after !== "object") return [];
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...keys].filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]));
}

function AuditPage() {
  const { id } = useParams();
  const [incident, setIncident] = useState(null);
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([getIncident(id), getAudit(id)])
      .then(([detail, auditRows]) => {
        if (!active) return;
        setIncident(detail);
        setEntries(auditRows);
      })
      .catch((loadError) => { if (active) setError(loadError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  if (loading) {
    return <div className="hud-page"><div className="hud hud-content hud-state"><span className="spinner" />Loading audit history…</div></div>;
  }
  if (error) {
    return <div className="hud-page"><div className="hud hud-content hud-state hud-error" role="alert">{error}</div><Link className="hud map-back-link" to="/console">Back to incident queue</Link></div>;
  }

  return (
    <div className="hud-page audit-page">
      <aside className="hud hud-left static-hud">
        <HudNavigation incidentId={id} />
        <section className="hud-section">
          <h2>INCIDENT</h2>
          <div className="audit-incident">
            <strong>{incident?.id || id}</strong>
            <span>{incident?.scenario_id || "Custom report"}</span>
            <b className={`queue-status status-${incident?.status}`}>{incident?.status}</b>
          </div>
        </section>
      </aside>

      <main className="hud hud-content">
        <div className="page-heading">
          <div>
            <div className="eyebrow">{incident?.scenario_id || "CUSTOM REPORT"} · CHANGE HISTORY</div>
            <h1>AUDIT TIMELINE</h1>
            <p>Original AI output is preserved alongside coordinator review actions.</p>
          </div>
          <Link className="button button-secondary" to={`/incident/${encodeURIComponent(id)}`}>BACK TO INCIDENT</Link>
        </div>
        <section className="audit-report"><div className="eyebrow">ORIGINAL REPORT</div><p>{incident?.report_text}</p></section>
        {entries.length === 0 ? (
          <div className="hud-state"><h2>No audit entries</h2><p>Actions for this incident will appear here.</p></div>
        ) : (
          <ol className="audit-timeline">
            {entries.map((entry) => {
              const isReview = entry.event_type.startsWith("review_");
              const changed = changedFields(entry.before, entry.after);
              return (
                <li className="audit-entry" key={entry.id}>
                  <div className="timeline-marker" />
                  <article className="audit-entry-card">
                    <div className="audit-entry-header">
                      <div><span className="audit-event">{entry.event_type.replaceAll("_", " ")}</span><span className="audit-actor">by {entry.actor}</span></div>
                      <time>{new Date(entry.created_at).toLocaleString()}</time>
                    </div>
                    {isReview ? (
                      <div className="audit-comparison">
                        <section><h3>Original Agnes output</h3><pre>{displayValue(entry.before)}</pre></section>
                        <section><h3>Coordinator final version</h3><pre>{displayValue(entry.after)}</pre></section>
                        {changed.length > 0 && (
                          <div className="changed-fields"><strong>Changed fields</strong><div>{changed.map((field) => <span key={field}>{field.replaceAll("_", " ")}</span>)}</div></div>
                        )}
                      </div>
                    ) : (
                      <div className="audit-payload-grid">
                        <div><h3>{entry.before ? "Before" : "Recorded output"}</h3><pre>{displayValue(entry.before || entry.after)}</pre></div>
                        {entry.before && entry.after && <div><h3>After</h3><pre>{displayValue(entry.after)}</pre></div>}
                      </div>
                    )}
                  </article>
                </li>
              );
            })}
          </ol>
        )}
      </main>
    </div>
  );
}

export default AuditPage;
