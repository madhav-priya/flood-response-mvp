import { useEffect, useState } from "react";
import { getLatestEvaluation, runEvaluation } from "../api/client.js";

function percent(value) {
  return value == null ? "—" : `${Math.round(Number(value) * 100)}%`;
}

function EvaluationPage() {
  const [evaluation, setEvaluation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getLatestEvaluation()
      .then((result) => { if (active) setEvaluation(result); })
      .catch((loadError) => {
        if (active && loadError.status !== 404) setError(loadError.message);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function handleRun() {
    setRunning(true);
    setError("");
    try {
      setEvaluation(await runEvaluation());
    } catch (runError) {
      setError(runError.message);
    } finally {
      setRunning(false);
    }
  }

  const results = evaluation?.results;
  const aggregate = results?.aggregate || {};
  const rows = results?.per_case || [];
  const triage = aggregate.triage_accuracy || {};
  const meanTriage = ["hazard_type", "severity", "road_blocked"].reduce(
    (sum, key) => sum + Number(triage[key] || 0),
    0,
  ) / 3;

  return (
    <div className="page-shell">
      <div className="page-heading">
        <div>
          <div className="eyebrow">System quality</div>
          <h1>Evaluation</h1>
          <p>Measure triage extraction and route behavior against fixed synthetic cases.</p>
        </div>
        <button className="button button-primary" onClick={handleRun} disabled={running || loading}>
          {running ? <><span className="spinner" />Running evaluation…</> : "Run evaluation"}
        </button>
      </div>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {loading ? (
        <div className="card state-card"><span className="spinner" />Loading latest evaluation…</div>
      ) : !evaluation ? (
        <div className="card empty-state">
          <span className="empty-icon">▤</span>
          <h2>No evaluation run yet</h2>
          <p>Run the fixed synthetic test set to see triage and route metrics.</p>
          <button className="button button-primary" onClick={handleRun} disabled={running}>{running ? <><span className="spinner" />Running evaluation…</> : "Run evaluation"}</button>
        </div>
      ) : (
        <>
          <div className="evaluation-meta">Last run {new Date(evaluation.created_at).toLocaleString()} · {aggregate.case_count ?? rows.length} cases</div>
          <div className="metric-card-grid">
            <section className="card summary-metric"><span className="metric-label">Triage accuracy</span><strong>{percent(meanTriage)}</strong><small>Average across hazard, severity, and road-blocked fields</small></section>
            <section className="card summary-metric"><span className="metric-label">Closure-aware pass</span><strong>{percent(aggregate.closure_aware_route_constraint_pass_rate)}</strong><small>Routes avoid all active closures</small></section>
            <section className="card summary-metric"><span className="metric-label">Baseline pass</span><strong>{percent(aggregate.baseline_route_pass_rate)}</strong><small>Unrestricted shortest-path comparison</small></section>
            <section className="card summary-metric"><span className="metric-label">Avg. processing time</span><strong>{Number(aggregate.processing_ms_average || 0).toFixed(0)}<small className="inline-unit"> ms</small></strong><small>Across all test cases</small></section>
            <section className="card summary-metric"><span className="metric-label">Agnes failures / retries</span><strong>{aggregate.failures ?? 0}<small className="inline-unit"> / {aggregate.retries_total ?? 0}</small></strong><small>{aggregate.used_cache_count ?? 0} cases used cache</small></section>
          </div>
          <section className="card table-card">
            <div className="section-heading">
              <div><div className="eyebrow">Case results</div><h2>Per-case metrics</h2></div>
            </div>
            {rows.length === 0 ? (
              <div className="empty-inline">This evaluation returned no case rows.</div>
            ) : (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Case</th>
                      <th>Hazard</th>
                      <th>Severity</th>
                      <th>Road blocked</th>
                      <th>Location</th>
                      <th>Closure-aware</th>
                      <th>Baseline</th>
                      <th>ETA Δ</th>
                      <th>Runtime</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.id}>
                        <td><strong>{row.id}</strong><small>{row.scenario_id}</small></td>
                        <td><span className={row.triage_accuracy?.hazard_type ? "result-pass" : "result-fail"}>{row.triage_accuracy?.hazard_type ? "Pass" : "Fail"}</span></td>
                        <td><span className={row.triage_accuracy?.severity ? "result-pass" : "result-fail"}>{row.triage_accuracy?.severity ? "Pass" : "Fail"}</span></td>
                        <td><span className={row.triage_accuracy?.road_blocked ? "result-pass" : "result-fail"}>{row.triage_accuracy?.road_blocked ? "Pass" : "Fail"}</span></td>
                        <td>{row.location_match_correct ? <span className="result-pass">Matched</span> : <span className="result-fail">Mismatch</span>}</td>
                        <td>{row.closure_aware_route_constraint_pass ? <span className="result-pass">Pass</span> : <span className="result-fail">Fail</span>}</td>
                        <td>{row.baseline_route_pass ? <span className="result-pass">Pass</span> : <span className="result-fail">Fail</span>}</td>
                        <td>{row.eta_difference_minutes == null ? "—" : `${Number(row.eta_difference_minutes).toFixed(1)} min`}</td>
                        <td>{row.processing_ms} ms{row.used_cache ? <small>Cached</small> : null}{row.failure && <small className="result-fail">Failed</small>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <aside className="reproduce-note">
            <strong>Reproduce this evaluation</strong>
            <span>Call <code>POST /evaluation/run</code>. Cases and synthetic route data are in <code>backend/data/test_cases.json</code>, <code>agnes_cache.json</code>, <code>road_graph.json</code>, and <code>closures.json</code>.</span>
          </aside>
        </>
      )}
    </div>
  );
}

export default EvaluationPage;
