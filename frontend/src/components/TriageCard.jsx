const hazards = ["flood", "roadblock", "other", "unknown"];
const severities = ["low", "medium", "high", "critical", "unknown"];

function TriageCard({
  triage,
  value,
  uncertainFields,
  sourceMode,
  sourceError,
  editable = false,
  onChange,
}) {
  const data = value || triage || {};
  const uncertain = uncertainFields || data.uncertain_fields || [];
  const isUncertain = (field) => uncertain.includes(field);
  const update = (field, nextValue) => onChange?.({ ...data, [field]: nextValue });

  return (
    <section className={`triage-card${editable ? " triage-card-editable" : ""}`}>
      <div className="triage-heading">
        <div>
          <div className="eyebrow">Triage suggestion</div>
          <h2>{editable ? "Coordinator assessment" : "Suggested assessment"}</h2>
        </div>
        {sourceMode === "agnes_live" && data.confidence !== undefined && data.confidence !== null ? (
          <div className="confidence-chip">
            <strong>{Math.round(Number(data.confidence) * 100)}%</strong>
            <span>model-reported confidence</span>
          </div>
        ) : sourceMode ? <div className="confidence-chip"><strong>Unscored</strong><span>not a live model score</span></div> : null}
      </div>

      {sourceMode && sourceMode !== "unknown" && (
        <div className={`triage-source triage-source-${sourceMode}`} role="status">
          <strong>{sourceMode === "agnes_live" ? "LIVE AGNES RESPONSE" : sourceMode === "cached_demo" ? "CACHED SYNTHETIC DEMO" : "OFFLINE RULE FALLBACK"}</strong>
          <span>{sourceMode === "agnes_live" ? "Model output; confidence is not calibrated." : sourceMode === "cached_demo" ? "Preset scenario result; this is not a live prediction." : "Keyword hints only. Severity and location remain unknown for coordinator review."}</span>
          {sourceError && <small>{sourceError}</small>}
        </div>
      )}

      <div className="triage-fields">
        <div className="triage-field">
          <label htmlFor={editable ? "triage-hazard" : undefined}>
            Hazard type {isUncertain("hazard_type") && <span className="uncertain-badge">Uncertain</span>}
          </label>
          {editable ? (
            <select id="triage-hazard" value={data.hazard_type || ""} onChange={(event) => update("hazard_type", event.target.value)}>
              <option value="">Select hazard</option>
              {hazards.map((hazard) => <option key={hazard} value={hazard}>{hazard}</option>)}
            </select>
          ) : <strong className="field-value">{data.hazard_type || "Not provided"}</strong>}
        </div>

        <div className="triage-field">
          <label htmlFor={editable ? "triage-severity" : undefined}>
            Severity {isUncertain("severity") && <span className="uncertain-badge">Uncertain</span>}
          </label>
          {editable ? (
            <select id="triage-severity" value={data.severity || ""} onChange={(event) => update("severity", event.target.value)}>
              <option value="">Select severity</option>
              {severities.map((severity) => <option key={severity} value={severity}>{severity}</option>)}
            </select>
          ) : <strong className={`field-value severity-text severity-${data.severity || "unknown"}`}>{data.severity || "Not provided"}</strong>}
        </div>

        <div className="triage-field triage-field-wide">
          <label htmlFor={editable ? "triage-location" : undefined}>
            Location from report {isUncertain("location_text") && <span className="uncertain-badge">Uncertain</span>}
          </label>
          {editable ? (
            <input id="triage-location" value={data.location_text || ""} onChange={(event) => update("location_text", event.target.value)} />
          ) : <strong className="field-value">{data.location_text || "Not provided"}</strong>}
        </div>

        <div className="triage-field">
          <label htmlFor={editable ? "triage-road-blocked" : undefined}>
            Road blocked {isUncertain("road_blocked") && <span className="uncertain-badge">Uncertain</span>}
          </label>
          {editable ? (
            <select
              id="triage-road-blocked"
              value={data.road_blocked === null || data.road_blocked === undefined ? "unknown" : String(data.road_blocked)}
              onChange={(event) => update("road_blocked", event.target.value === "unknown" ? null : event.target.value === "true")}
            >
              <option value="unknown">Unknown</option>
              <option value="true">Yes</option>
              <option value="false">No</option>
            </select>
          ) : <strong className="field-value">{data.road_blocked === null || data.road_blocked === undefined ? "Unknown" : data.road_blocked ? "Yes" : "No"}</strong>}
        </div>

        <div className="triage-field triage-field-wide">
          <label htmlFor={editable ? "triage-blocked-roads" : undefined}>
            Blocked roads {isUncertain("blocked_roads") && <span className="uncertain-badge">Uncertain</span>}
          </label>
          {editable ? (
            <textarea
              id="triage-blocked-roads"
              rows="2"
              value={(data.blocked_roads || []).join(", ")}
              onChange={(event) => update("blocked_roads", event.target.value.split(/[,;\n]/).map((road) => road.trim()).filter(Boolean))}
              placeholder="Separate road names with commas"
            />
          ) : (
            <div className="tag-list">
              {(data.blocked_roads || []).length
                ? data.blocked_roads.map((road) => <span className="road-tag" key={road}>{road}</span>)
                : <span className="muted">None identified</span>}
            </div>
          )}
        </div>

        <div className="triage-field triage-field-wide">
          <label htmlFor={editable ? "triage-quote" : undefined}>
            Supporting quote {isUncertain("supporting_quote") && <span className="uncertain-badge">Uncertain</span>}
          </label>
          {editable ? (
            <textarea id="triage-quote" rows="2" value={data.supporting_quote || ""} onChange={(event) => update("supporting_quote", event.target.value)} />
          ) : <blockquote>{data.supporting_quote ? `“${data.supporting_quote}”` : "No quote provided"}</blockquote>}
        </div>

        {editable && (
          <>
            <div className="triage-field">
              <label htmlFor="triage-confidence">Confidence (0–1)</label>
              <input
                id="triage-confidence"
                type="number"
                min="0"
                max="1"
                step="0.01"
                value={data.confidence ?? 0}
                onChange={(event) => update("confidence", Number(event.target.value))}
              />
            </div>
            <div className="triage-field">
              <label htmlFor="triage-uncertain">Uncertain fields</label>
              <input
                id="triage-uncertain"
                value={uncertain.join(", ")}
                onChange={(event) => update("uncertain_fields", event.target.value.split(",").map((field) => field.trim()).filter(Boolean))}
                placeholder="Comma-separated field names"
              />
            </div>
          </>
        )}
      </div>
    </section>
  );
}

export default TriageCard;
