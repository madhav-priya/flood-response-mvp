const options = [
  { value: "closure", label: "Closure-aware" },
  { value: "baseline", label: "Baseline (ignores closures)" },
  { value: "both", label: "Both" },
];

function RouteToggle({ value = "both", onChange }) {
  return (
    <fieldset className="route-toggle">
      <legend>Routes shown</legend>
      <div className="route-toggle-options">
        {options.map((option) => (
          <label className={value === option.value ? "selected" : ""} key={option.value}>
            <input
              type="radio"
              name="route-view"
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange?.(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default RouteToggle;
