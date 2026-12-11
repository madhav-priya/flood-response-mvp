import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import AuditPage from "./pages/AuditPage.jsx";
import EvaluationPage from "./pages/EvaluationPage.jsx";
import IncidentQueue from "./pages/IncidentQueue.jsx";
import PlanPage from "./pages/PlanPage.jsx";
import ReviewPage from "./pages/ReviewPage.jsx";

function HudTopBar() {
  const { pathname } = useLocation();
  const currentStep = pathname.includes("/plan")
    ? 3
    : pathname.includes("/audit")
      ? 3
      : pathname.includes("/incident/")
        ? 2
        : pathname === "/evaluation"
          ? -1
          : 0;

  return (
    <header className="app-header hud-topbar">
      <div className="brand-title">FLOOD RESPONSE PLANNER</div>
      {currentStep >= 0 && (
        <ol className="hud-steps" aria-label="Incident workflow">
          {["REPORT", "TRIAGE", "REVIEW", "ROUTE"].map((step, index) => (
            <li
              key={step}
              className={index < currentStep ? "is-done" : index === currentStep ? "is-current" : ""}
              aria-current={index === currentStep ? "step" : undefined}
            >
              {step}
            </li>
          ))}
        </ol>
      )}
      <div className="simulation-badge">SIMULATION: synthetic data, no real dispatch</div>
    </header>
  );
}

function AppRoutes() {
  return (
    <div className="app-shell">
      <HudTopBar />
      <main className="app-main">
        <Routes>
          <Route path="/" element={<IncidentQueue />} />
          <Route path="/incident/:id" element={<ReviewPage />} />
          <Route path="/incident/:id/plan" element={<PlanPage />} />
          <Route path="/incident/:id/audit" element={<AuditPage />} />
          <Route path="/evaluation" element={<EvaluationPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AppRoutes />
    </BrowserRouter>
  );
}

export default App;
