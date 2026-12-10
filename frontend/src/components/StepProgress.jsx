const steps = ["Report", "Triage", "Review", "Route"];

function currentStep(status) {
  if (status === "triaged") return 1;
  if (status === "approved" || status === "rejected") return 2;
  if (status === "planned") return 3;
  return 0;
}

function StepProgress({ status = "new" }) {
  const active = currentStep(status);

  return (
    <ol className="step-progress" aria-label="Incident workflow">
      {steps.map((step, index) => (
        <li
          className={`step-item${index < active ? " is-complete" : ""}${index === active ? " is-current" : ""}`}
          key={step}
          aria-current={index === active ? "step" : undefined}
        >
          <span className="step-number">{index < active ? "✓" : index + 1}</span>
          <span>{step}</span>
        </li>
      ))}
    </ol>
  );
}

export default StepProgress;
