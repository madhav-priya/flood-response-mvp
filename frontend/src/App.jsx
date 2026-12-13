import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import AuditPage from "./pages/AuditPage.jsx";
import EvaluationPage from "./pages/EvaluationPage.jsx";
import IncidentQueue from "./pages/IncidentQueue.jsx";
import LandingPage from "./pages/LandingPage.jsx";
import PlanPage from "./pages/PlanPage.jsx";
import ReviewPage from "./pages/ReviewPage.jsx";

function HudTopBar() {
  return (
    <header className="app-header hud-topbar">
      <div className="brand-title">RESCUEMIND</div>
      <p className="header-description">Flood and road incident coordination</p>
      <div className="simulation-badge">SIMULATION: synthetic data, no real dispatch</div>
    </header>
  );
}

function AppRoutes() {
  const { pathname } = useLocation();
  return (
    <div className="app-shell">
      {pathname !== "/" && <HudTopBar />}
      <main className="app-main">
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/console" element={<IncidentQueue />} />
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
