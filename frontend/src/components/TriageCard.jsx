const choices = {
  hazard_type: [["flood", "Flood"], ["roadblock", "Road blockage"], ["other", "Other"], ["unknown", "Unknown"]],
  severity: [["low", "Low"], ["medium", "Medium"], ["high", "High"], ["critical", "Critical"], ["unknown", "Unknown"]],
};

function TriageCard({ triage, value, sourceMode, sourceError, editable = false, onChange }) {
  const data = value || triage || {};
  const update = (key, next) => onChange?.({ ...data, [key]: next });
  const fields = [
    ["hazard_type", "Hazard"], ["severity", "Severity"],
    ["location_text", "Location"], ["road_blocked", "Road blocked?"],
  ];
  const display = (key) => key === "road_blocked"
    ? data[key] == null ? "Unknown" : data[key] ? "Yes" : "No"
    : choices[key]?.find(([value]) => value === data[key])?.[1] || data[key] || "Unknown";

  return (
    <section className={`triage-card${editable ? " triage-card-editable" : ""}`}>
      <div className="eyebrow">{editable ? "Check or correct" : "Agnes suggested"}</div>
      {!editable && sourceMode && (
        <div className={`triage-source triage-source-${sourceMode}`} role="status">
          <strong>{sourceMode === "agnes_live" ? "LIVE AGNES RESPONSE" : sourceMode === "cached_demo" ? "DEMO RESPONSE" : "OFFLINE KEYWORD HINT"}</strong>
          {sourceError && <small>{sourceError}</small>}
        </div>
      )}
      <div className="triage-fields">
        {fields.map(([key, label]) => (
          <div className="triage-field" key={key}>
            <label htmlFor={editable ? `triage-${key}` : undefined}>{label}</label>
            {editable && choices[key] ? (
              <select id={`triage-${key}`} value={data[key] || "unknown"} onChange={(event) => update(key, event.target.value)}>
                {choices[key].map(([option, title]) => <option key={option} value={option}>{title}</option>)}
              </select>
            ) : editable && key === "road_blocked" ? (
              <select id="triage-road_blocked" value={data[key] == null ? "unknown" : String(data[key])} onChange={(event) => update(key, event.target.value === "unknown" ? null : event.target.value === "true")}>
                <option value="unknown">Unknown</option><option value="true">Yes</option><option value="false">No</option>
              </select>
            ) : editable ? (
              <input id={`triage-${key}`} value={data[key] || ""} onChange={(event) => update(key, event.target.value)} />
            ) : <strong className="field-value">{display(key)}</strong>}
          </div>
        ))}
        <div className="triage-field triage-field-wide">
          <label htmlFor={editable ? "triage-blocked-roads" : undefined}>Blocked roads</label>
          {editable ? (
            <input id="triage-blocked-roads" value={(data.blocked_roads || []).join(", ")} onChange={(event) => update("blocked_roads", event.target.value.split(",").map((road) => road.trim()).filter(Boolean))} placeholder="Road name, if known" />
          ) : <strong className="field-value">{(data.blocked_roads || []).join(", ") || "Not identified"}</strong>}
        </div>
      </div>
    </section>
  );
}

export default TriageCard;
