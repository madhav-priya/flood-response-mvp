import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useMotionValueEvent, useScroll } from "framer-motion";
import { getDemoPreview, getGraph } from "../api/client.js";
import MapView from "../components/MapView.jsx";

const stages = [
  {
    eyebrow: "01 · INTAKE",
    title: "A report starts with what someone saw.",
    body: "A short message gives the team a place to begin. This sample is synthetic and is shown for demonstration only.",
  },
  {
    eyebrow: "02 · AGNES TRIAGE",
    title: "Key details are brought into view.",
    body: "Agnes can extract a hazard, severity, location text and blockage status. A coordinator checks the result before routing.",
  },
  {
    eyebrow: "03 · COORDINATOR REVIEW",
    title: "Closures stay under human review.",
    body: "The demo closure is an example input. Road geometry comes from OpenStreetMap; closure reports and response unit locations are simulated.",
  },
  {
    eyebrow: "04 · ROUTING",
    title: "Compare routes across the road graph.",
    body: "After review, RescueMind calculates a closure-aware route and a baseline comparison on the current Bengaluru OSM network. It does not dispatch units.",
  },
];

function BrandMark() {
  return <span className="landing-mark" aria-hidden="true"><i /><i /><b /></span>;
}

function MapPanel({ graph, preview, stage, loading, label }) {
  const hasRoute = stage >= 3 && preview?.route_plan;
  return (
    <div className="landing-map-panel">
      {loading ? (
        <div className="landing-map-loading">Loading the Bengaluru road graph…</div>
      ) : graph ? (
        <MapView
          graph={graph}
          plan={hasRoute ? preview.route_plan : null}
          incidentId={stage >= 1 ? "DEMO" : null}
          incidentNodeId={stage >= 1 ? preview?.location_node_id : null}
          activeClosureIds={stage >= 2 ? preview?.active_closure_ids || [] : []}
          routeMode={stage >= 3 ? "both" : "closure"}
          unitId={hasRoute ? preview.route_plan.unit_id : null}
          zoneName={graph.zone_name}
          variant="editorial"
          showIncident={stage >= 1}
          showUnit={Boolean(hasRoute)}
        />
      ) : (
        <div className="landing-map-loading">{label || "Map preview unavailable. Open the console to retry."}</div>
      )}
      {graph && (
        <div className="landing-map-meta">
          <span>{graph.zone_name}</span>
          <span>{stage >= 3 ? "SIMULATED ROUTE PREVIEW" : stage >= 2 ? "DEMO CLOSURE REVIEW" : "OPENSTREETMAP ROAD GRAPH"}</span>
        </div>
      )}
      <span className="orbit orbit-one" aria-hidden="true" />
      <span className="orbit orbit-two" aria-hidden="true" />
      <Link className="map-plus" to="/console" aria-label="Open interactive incident map">+</Link>
    </div>
  );
}

function LandingPage() {
  const [graph, setGraph] = useState(null);
  const [preview, setPreview] = useState(null);
  const [mapError, setMapError] = useState("");
  const [loading, setLoading] = useState(true);
  const [stage, setStage] = useState(0);
  const storyRef = useRef(null);
  const { scrollYProgress } = useScroll({ target: storyRef, offset: ["start start", "end end"] });

  useMotionValueEvent(scrollYProgress, "change", (progress) => {
    const next = progress < 0.23 ? 0 : progress < 0.48 ? 1 : progress < 0.73 ? 2 : 3;
    setStage((current) => current === next ? current : next);
  });

  useEffect(() => {
    let active = true;
    Promise.allSettled([getGraph(), getDemoPreview()])
      .then(([graphResult, previewResult]) => {
        if (!active) return;
        if (graphResult.status === "fulfilled") setGraph(graphResult.value);
        else setMapError(graphResult.reason.message);
        if (previewResult.status === "fulfilled") setPreview(previewResult.value);
        else setMapError((current) => current || previewResult.reason.message);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const current = stages[stage];
  const triage = preview?.triage;

  return (
    <div className="landing-page min-h-screen">
      <header className="landing-nav">
        <Link className="landing-brand" to="/" aria-label="RescueMind overview"><BrandMark /><span>RESCUEMIND</span></Link>
        <nav aria-label="Main navigation">
          <a href="#overview">OVERVIEW</a>
          <a href="#workflow">WORKFLOW</a>
          <a href="#triage">TRIAGE</a>
          <a href="#routing">ROUTING</a>
          <Link to="/evaluation">EVALUATION</Link>
        </nav>
        <Link className="landing-cta landing-cta-small" to="/console">LAUNCH CONSOLE <span>↗</span></Link>
      </header>

      <main>
        <section className="landing-hero" id="overview">
          <div className="landing-hero-copy">
              <span className="landing-kicker">BENGALURU DEMO · {graph?.zone_name || "BELLANDUR–MARATHAHALLI OSM ZONE"}</span>
            <h1><span>Clarity</span><br /><em>in crisis.</em></h1>
            <p>Text-first SOS triage with Agnes, coordinator review, and closure-aware route comparisons on Bengaluru’s OpenStreetMap road graph.</p>
            <div className="landing-actions">
              <a className="landing-cta" href="#workflow">EXPLORE WORKFLOW <span>↓</span></a>
              <Link className="landing-text-link" to="/console">Open incident console <span>↗</span></Link>
            </div>
            <div className="landing-disclaimer"><span /> Demo only · sample reports, closures and response units are simulated. No live dispatch.</div>
          </div>
          <div className="landing-hero-visual">
            <MapPanel graph={graph} preview={null} stage={0} loading={loading} label={mapError} />
            <div className="visual-caption"><span>12 DEC 2026 · BLR ZONE</span><span>01 / ROAD NETWORK</span></div>
          </div>
          <div className="landing-bottom-rule" aria-hidden="true"><i /><i /><i /></div>
        </section>

        <section className="landing-story" id="workflow" ref={storyRef}>
          <div className="story-sticky">
            <div className="story-copy" id="triage">
              <div className="story-topline"><span>FROM SIGNAL TO ROUTE</span><span>0{stage + 1} / 04</span></div>
              <motion.div
                key={stage}
                className="story-step"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.38, ease: "easeOut" }}
              >
                <span className="landing-kicker">{current.eyebrow}</span>
                <h2>{current.title}</h2>
                <p>{current.body}</p>
                {stage === 0 && preview && <blockquote>“{preview.report_text}”</blockquote>}
                {stage === 1 && triage && (
                  <dl className="triage-feed">
                    <div><dt>Hazard type</dt><dd>{triage.hazard_type}</dd></div>
                    <div><dt>Severity level</dt><dd>{triage.severity}</dd></div>
                    <div><dt>Location text</dt><dd>{triage.location_text}</dd></div>
                    <div><dt>Road blocked</dt><dd>{triage.road_blocked ? "Reported blocked" : "Not reported blocked"}</dd></div>
                    <div><dt>Supporting quote</dt><dd>“{triage.supporting_quote}”</dd></div>
                    <div><dt>Uncertainty</dt><dd>{triage.uncertain_fields.join(" · ")}</dd></div>
                  </dl>
                )}
                {stage === 2 && preview && <div className="story-callout"><span className="status-dot terracotta" /> Example closure: {preview.closure_road_name}</div>}
                {stage === 3 && preview?.route_plan && (
                  <div className="route-metrics">
                    <div><span>CLOSURE-AWARE</span><strong>{preview.route_plan.closure_aware.eta_minutes?.toFixed(1) ?? "—"}<small> min</small></strong></div>
                    <div><span>BASELINE</span><strong>{preview.route_plan.baseline.eta_minutes?.toFixed(1) ?? "—"}<small> min</small></strong><small className="route-flag">{preview.route_plan.baseline.closed_edges_crossed?.length ? `Crosses ${preview.route_plan.baseline.closed_edges_crossed.length} selected closure` : "No selected closure crossed"}</small></div>
                    <p>Calculated from the current OSM graph · assumed 25 km/h · demo unit location</p>
                  </div>
                )}
                {preview && <small className="story-source">{preview.source}</small>}
              </motion.div>
              <div className="story-progress" aria-label={`Workflow step ${stage + 1} of 4`}>
                {stages.map((item, index) => <span key={item.eyebrow} className={index <= stage ? "is-active" : ""} />)}
              </div>
              <Link className="landing-text-link" to="/console">Continue in incident console <span>↗</span></Link>
            </div>
            <div className="story-map" id="routing">
              <MapPanel graph={graph} preview={preview} stage={stage} loading={loading} label={mapError} />
              <div className="visual-caption"><span>{current.eyebrow}</span><span>SCROLL TO FOLLOW THE WORKFLOW ↓</span></div>
            </div>
          </div>
        </section>

        <section className="landing-footer" id="evaluation">
          <div><span className="landing-kicker">RESCUEMIND · BENGALURU</span><h2>Human review.<br /><em>Clearer decisions.</em></h2></div>
          <p>Agnes assists with structured triage. Coordinators review every incident and closure before a simulated route is calculated.</p>
          <div className="landing-footer-actions"><Link className="landing-cta" to="/console">LAUNCH CONSOLE <span>↗</span></Link><Link className="landing-text-link" to="/evaluation">View evaluation <span>↗</span></Link></div>
        </section>
      </main>
      <footer className="landing-bottom-rule footer-rule" aria-hidden="true"><i /><i /><i /></footer>
    </div>
  );
}

export default LandingPage;
