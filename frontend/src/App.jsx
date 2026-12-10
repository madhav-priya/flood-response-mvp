import { BrowserRouter, Navigate, NavLink, Route, Routes } from "react-router-dom";
import AuditPage from "./pages/AuditPage.jsx";
import EvaluationPage from "./pages/EvaluationPage.jsx";
import IncidentQueue from "./pages/IncidentQueue.jsx";
import PlanPage from "./pages/PlanPage.jsx";
import ReviewPage from "./pages/ReviewPage.jsx";

function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <div className="app-shell">
        <header className="app-header">
          <div className="header-brand">
            <div className="brand-mark" aria-hidden="true">FR</div>
            <div>
              <div className="brand-title">Flood Response Planner</div>
              <div className="brand-subtitle">Coordinator workspace</div>
            </div>
          </div>
          <div className="simulation-badge">
            <span className="simulation-dot" />
            Simulation: synthetic data, no real dispatch
          </div>
          <nav className="main-nav" aria-label="Main navigation">
            <NavLink to="/" end>Incidents</NavLink>
            <NavLink to="/evaluation">Evaluation</NavLink>
          </nav>
        </header>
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
        <footer className="app-footer">
          Demonstration environment · All incidents, roads, and closures are synthetic
        </footer>
      </div>
    </BrowserRouter>
  );
}

export default App;
