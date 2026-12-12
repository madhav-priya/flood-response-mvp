# Flood Response MVP Status Report

Audit date: 2026-12-11

This report is a historical baseline snapshot. Agnes wiring, retries, offline provenance, SQLite handling, CORS, review validation, setup, and current verification have since changed; use `HANDOVER.md` for current status and remaining work. Do not treat the risks and run commands below as current without checking that handover.

Scope audited: `backend/app`, `backend/data`, `backend/scripts`, `backend/tests`, and `frontend/src`.

Status definitions:

- **Complete**: working logic was read and exercised or directly verified.
- **Partial**: useful implementation exists but an important behavior is incomplete or unverified.
- **Stub**: only a heading/docstring/TODO/pass or no executable behavior.
- **Broken**: implemented behavior would fail at runtime or has a demonstrated contract/runtime error.

## 1. File-by-file status

| File | Status | What it does | Missing or wrong |
|---|---|---|---|
| `backend/app/__init__.py` | Stub | Package marker. | Only a docstring; no runtime behavior. |
| `backend/app/config.py` | Complete | Loads `.env` values for Agnes, database path, and cache mode. | No issue found. |
| `backend/app/db.py` | Complete | Opens SQLite connections, enables foreign keys, and creates all tables. | `DB_PATH` is relative to the process working directory; commands must be run from `backend`. |
| `backend/app/main.py` | Complete | Creates FastAPI app, CORS middleware, lifespan initialization/seeding, and includes all routers. | CORS is permissive (`*`). |
| `backend/app/models.py` | Stub | Contains only a docstring. | No database models; the project uses raw SQLite and Pydantic schemas instead. |
| `backend/app/schemas.py` | Complete | Defines request/response schemas for triage, incidents, reviews, plans, audit entries, and evaluation. | No issue found in the schemas used by the live flow. |
| `backend/app/routers/__init__.py` | Stub | Package marker. | Only a docstring. |
| `backend/app/routers/audit.py` | Complete | Verifies the incident exists and returns chronological audit entries with decoded JSON. | No issue found. |
| `backend/app/routers/evaluation.py` | Complete | Runs/saves evaluation and returns the latest saved run. | It catches `NotImplementedError`, but `run_all()` is implemented; this is harmless. |
| `backend/app/routers/incidents.py` | Complete | Lists/creates incidents, serves scenarios, and returns latest triage/review/plan details. | It has no response model for incident detail or scenarios; runtime fields nevertheless match frontend use. |
| `backend/app/routers/plan.py` | Complete | Computes/persists closure-aware and baseline plans and updates status to `planned`. | Does not validate selected node/closure IDs against graph data before routing. |
| `backend/app/routers/review.py` | Complete | Persists approve/revise/reject decisions and preserves original Agnes output in audit. | Does not validate selected node/closure IDs; invalid IDs can be stored. |
| `backend/app/routers/triage.py` | Complete | Calls Agnes, validates output, persists raw/parsed data, updates status, and writes audit. | Returns 502 if live call fails and no cache exists. |
| `backend/app/services/__init__.py` | Stub | Package marker. | Only a docstring. |
| `backend/app/services/agnes_client.py` | Partial | Makes a real HTTP call, parses JSON, validates fields, retries selected failures, and falls back to cache. | The endpoint/request/response adapter is explicitly marked TODO. HTTP errors do not retry. The configured API contract is therefore unverified. |
| `backend/app/services/audit_log.py` | Complete | Writes audit records, including within a caller's transaction. | No issue found. |
| `backend/app/services/evaluator.py` | Complete | Runs deterministic cache-backed test cases and computes triage, location, route, runtime, and failure metrics. | `baseline_route_pass` means "baseline did not cross a closure", which is intentionally low for closure cases. |
| `backend/app/services/routing.py` | Complete | Loads a NetworkX graph, matches locations, removes closed edges, selects a unit, and computes both route variants. | No graph integrity validation is performed at load time; the current fixture is valid. |
| `backend/app/services/triage_validator.py` | Complete | Normalizes untrusted AI output and marks missing/invalid/low-confidence fields. | It defaults invalid fields rather than rejecting the whole result, which is intentional for coordinator review. |
| `backend/data/agnes_cache.json` | Complete | Contains six deterministic cached Agnes triage responses. | No issue found. |
| `backend/data/closures.json` | Complete | Maps six scenarios to closed edge IDs. | `scenario_clear_orr` intentionally has no closures. |
| `backend/data/road_graph.json` | Complete | Defines 30 nodes and 45 bidirectional edges with coordinates, lengths, speeds, and names. | The data is synthetic; there is no source-data generation pipeline. |
| `backend/data/test_cases.json` | Complete | Defines ten evaluation cases with expected triage, location, and closure IDs. | No issue found. |
| `backend/data/units.json` | Complete | Defines three available response units and their base nodes. | No issue found. |
| `backend/scripts/build_graph.py` | Stub | Intended to build graph data. | Only a TODO comment; it does not generate or validate anything. |
| `backend/tests/test_routing.py` | Complete | Tests closure avoidance, baseline closure crossing, and explicit no-path behavior. | It covers routing only; it does not test API or frontend integration. |
| `frontend/src/App.jsx` | Complete | Defines header, badge, navigation, and all routes. | No issue found. |
| `frontend/src/main.jsx` | Complete | Mounts React in strict mode and loads global CSS. | No issue found. |
| `frontend/src/api/client.js` | Complete | Provides all frontend API calls and normalized error handling. | No frontend call has no matching backend endpoint. |
| `frontend/src/components/MapView.jsx` | Complete | Renders Leaflet tiles, graph nodes, closed roads, routes, and unit/incident markers. | It relies on the backend's coordinates; the AI does not supply them. |
| `frontend/src/components/RouteToggle.jsx` | Complete | Provides closure-aware, baseline, and both-route controls. | No issue found. |
| `frontend/src/components/StepProgress.jsx` | Complete | Maps incident statuses to workflow progress. | No issue found. |
| `frontend/src/components/TriageCard.jsx` | Complete | Displays/editable triage fields and uncertainty badges. | No issue found. |
| `frontend/src/pages/AuditPage.jsx` | Complete | Loads incident/audit data and displays a timeline with original versus edited output. | No issue found. |
| `frontend/src/pages/EvaluationPage.jsx` | Complete | Loads latest results, runs evaluation, and renders summary metrics and a per-case table. | No issue found. |
| `frontend/src/pages/IncidentQueue.jsx` | Complete | Lists incidents, status badges, scenario selection, text creation, loading, empty, success, and error states. | No issue found. |
| `frontend/src/pages/PlanPage.jsx` | Complete | Shows both route metrics, baseline closure warning, map/toggle, assumptions, loading, empty, and error states. | No issue found. |
| `frontend/src/pages/ReviewPage.jsx` | Complete | Runs triage and provides approve/revise/reject, node selection, closure selection, and review note controls. | It can preselect a best-effort node, so coordinator confirmation remains important. |
| `frontend/src/styles/index.css` | Complete | Implements the responsive application layout and component states. | No issue found. |

## 2. Website feature checklist

| Feature | Status | Evidence |
|---|---|---|
| Header with "Simulation: synthetic data" badge and navigation | **Done** | `frontend/src/App.jsx`: `App`, header badge, `NavLink` entries for Incidents and Evaluation. |
| Incident queue: list, status badges, create from text or scenario | **Done** | `frontend/src/pages/IncidentQueue.jsx`: `IncidentQueue`, `handleSubmit`, `chooseScenario`; `listIncidents`, `createIncident`, `getScenarios`. |
| Agnes triage call: real API call, retries, JSON parsing, cached fallback | **Partial** | `backend/app/services/agnes_client.py`: `_call_agnes`, `_parse_agnes_output`, `run_triage`, `_cached_result`. The endpoint contract is explicitly TODO and non-2xx responses do not retry. |
| Triage card with uncertainty badges | **Done** | `frontend/src/components/TriageCard.jsx`: `TriageCard`, `isUncertain`, `uncertain-badge`. |
| Coordinator review form: approve, revise, reject, node dropdown, closure checkboxes | **Done** | `frontend/src/pages/ReviewPage.jsx`: `handleReview`, `toggleClosure`, location `<select>`, closure `<input type="checkbox">`. Backend enforcement is in `backend/app/routers/review.py`: `review_incident`. |
| Audit trail: original AI output preserved next to coordinator edits | **Done** | `backend/app/routers/review.py`: `review_incident` writes `original_output` as `before` and `final_triage` as `after`; `frontend/src/pages/AuditPage.jsx`: `AuditPage` displays the comparison. |
| Road graph data and routing with NetworkX | **Done** | `backend/data/road_graph.json`; `backend/app/services/routing.py`: `load_graph`, `_graph_without_closures`, `_route_result`, `compute_plan`. |
| Closure-aware route vs baseline route, both computed and returned | **Done** | `backend/app/services/routing.py`: `compute_plan`; `backend/app/routers/plan.py`: `plan_incident`; `frontend/src/pages/PlanPage.jsx`: route cards and map. |
| Leaflet map: tiles, closed roads red, routes, markers, route toggle | **Done** | `frontend/src/components/MapView.jsx`: `MapView`, `TileLayer`, red closed-road `Polyline`, baseline/closure routes, incident/unit markers; `RouteToggle`. |
| Plan page: ETA, distance, warning, assumptions | **Done** | `frontend/src/pages/PlanPage.jsx`: `formatMinutes`, `formatDistance`, baseline warning, route metrics, assumptions list. |
| Evaluation: test cases, metrics, run button, results table | **Done** | `backend/app/services/evaluator.py`: `run_all`; `backend/app/routers/evaluation.py`: `run_evaluation`; `frontend/src/pages/EvaluationPage.jsx`: `EvaluationPage`. |
| Audit page timeline | **Done** | `frontend/src/pages/AuditPage.jsx`: `AuditPage`, `audit-timeline`, `audit-entry`. |
| Loading, empty, and error states | **Done** | Present in `IncidentQueue`, `ReviewPage`, `PlanPage`, `AuditPage`, and `EvaluationPage`. |
| Step progress bar | **Done** | `frontend/src/components/StepProgress.jsx`: `currentStep`, `StepProgress`. |

## 3. Frontend-backend wiring

The backend routers expose 11 application endpoints. All are called by the frontend except none; there are no frontend calls without a matching endpoint.

| Backend endpoint | Frontend caller | Contract match |
|---|---|---|
| `GET /incidents` | `frontend/src/api/client.js`: `listIncidents` | Matches `Incident` fields: `id`, `report_text`, `scenario_id`, `status`, `created_at`. |
| `POST /incidents` | `frontend/src/api/client.js`: `createIncident` | Frontend sends `report_text` and `scenario_id`; matches `IncidentCreate`. Response matches `Incident`. |
| `GET /scenarios` | `frontend/src/api/client.js`: `getScenarios` | No response schema exists, but runtime fields used by the frontend (`id`, `scenario_id`, `report_text`) match `test_cases.json`. |
| `GET /incidents/{incident_id}` | `frontend/src/api/client.js`: `getIncident` | No response schema exists; backend provides the fields consumed by the frontend (`triage_suggestion`, `review`, `route_plan`, and incident fields). |
| `POST /incidents/{incident_id}/triage` | `frontend/src/api/client.js`: `runTriage` | No response schema exists; frontend does not consume the response directly and refreshes via `getIncident`. |
| `POST /incidents/{incident_id}/review` | `frontend/src/api/client.js`: `submitReview` | Frontend sends `action`, `revised_triage`, `location_node_id`, `active_closure_ids`, and `note`; matches `ReviewAction`. |
| `GET /graph` | `frontend/src/api/client.js`: `getGraph` | Runtime fields `nodes`, `edges`, and `closures` match frontend usage. |
| `POST /incidents/{incident_id}/plan` | `frontend/src/api/client.js`: `computePlan` | Matches `RoutePlan`: `id`, `incident_id`, `unit_id`, `closure_aware`, `baseline`, `assumptions`, `created_at`. |
| `POST /evaluation/run` | `frontend/src/api/client.js`: `runEvaluation` | Runtime response `id`, `results`, `created_at` matches frontend usage. |
| `GET /evaluation/latest` | `frontend/src/api/client.js`: `getLatestEvaluation` | Matches `EvaluationSummary`. |
| `GET /incidents/{incident_id}/audit` | `frontend/src/api/client.js`: `getAudit` | Matches `AuditEntry`: `id`, `incident_id`, `event_type`, `actor`, `before`, `after`, `created_at`. |

`GET /health` exists in `backend/app/main.py` but is not in a router and is not called by the frontend.

No field-name mismatches were found. The only contract weakness is that several endpoints lack explicit response models, not a mismatched field.

## 4. Data check

| Data item | Count/result |
|---|---|
| Nodes | 30 |
| Edges | 45 |
| Units | 3 |
| Closure scenarios | 6 |
| Test cases | 10 |
| Cached Agnes responses | 6 |

Validation results:

- No target files in the audited directories are zero bytes.
- No edges refer to missing nodes.
- No test-case ground-truth node IDs are missing.
- No test-case ground-truth edge IDs are missing.
- Every test case's scenario has a closure entry and a cached Agnes response.
- `scenario_clear_orr` has an empty closure list; this is valid and represents a clear-road case.
- All 10 test cases have valid graph references.

The evaluation run completed successfully:

- 10 cases
- Hazard accuracy: 100%
- Severity accuracy: 100%
- Road-blocked accuracy: 100%
- Location-match accuracy: 100%
- Closure-aware route pass rate: 100%
- Baseline pass rate: 20%
- Mean ETA difference: 0.7745 minutes
- Cache use: 10/10
- Failures: 0

## 5. Config and run readiness

### Environment variables

`backend/.env.example` and `frontend/.env.example` match the variables read by code:

- Backend: `AGNES_API_URL`, `AGNES_API_KEY`, `AGNES_MODEL`, `DB_PATH`, `USE_CACHED_AGNES`.
- Frontend: `VITE_API_URL`.

No code reads any additional environment variable. The root `.env.example` is used by backend `load_dotenv()` when run from `backend`.

### Dependencies

`backend/requirements.txt` contains every imported third-party backend package: FastAPI, Uvicorn, Pydantic, NetworkX, HTTPX, and python-dotenv.

`frontend/package.json` contains every imported frontend package: React, React DOM, React Router DOM, Leaflet, React Leaflet, Vite, and the Vite React plugin.

No imported package is missing from the relevant manifest.

### CORS and router registration

- CORS permits every origin (`*`) and every method/header, with credentials disabled. This is acceptable for a local demo but too permissive for a deployed service.
- `backend/app/main.py` includes every router: incidents, triage, review, plan, evaluation, and audit.
- OpenAPI generation registered all 11 router endpoints.

### Exact run commands

From the project root:

```powershell
cd backend
.\venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

In a second terminal:

```powershell
cd frontend
npm run dev
```

The frontend defaults to `http://localhost:8000`; set `VITE_API_URL` in `frontend/.env` if the backend uses another URL.

## 6. Bugs and risks

Ordered by likelihood of breaking a live demo:

1. **High — real Agnes contract is unfinished.** `backend/app/services/agnes_client.py:40` says to adapt the endpoint, request body, and response parsing to Agnes docs. The code assumes an OpenAI-compatible `choices[0].message.content` response. A real Agnes endpoint with a different contract will fail.
2. **High — custom text reports cannot be triaged without a configured live API or cache entry.** `backend/app/services/agnes_client.py:176-179` falls back to cache, but a custom report has no scenario ID and therefore no cache entry. `backend/app/routers/triage.py:29-34` then returns 502.
3. **Medium — HTTP failures are not retried.** `backend/app/services/agnes_client.py:181-198` retries timeout, JSON decode, and `ValueError`, but a normal HTTP 4xx/5xx response raises `HTTPError` and immediately exits the retry loop.
4. **Medium — database location depends on the working directory.** `backend/app/config.py:10` defaults to `./app.db`; `backend/app/db.py:10-15` uses that path. Running Uvicorn from the project root creates a different database than running it from `backend`.
5. **Medium — review values are not checked against graph IDs.** `backend/app/routers/review.py:66-70` stores `location_node_id` and `active_closure_ids` without validation. `backend/app/routers/plan.py:74-75` later passes them to routing. Invalid IDs produce explicit route errors rather than a rejected review.
6. **Low — CORS is unrestricted.** `backend/app/main.py:28-33` allows every origin and method/header. This is not a local-demo blocker but exposes a deployed API unnecessarily.
7. **Low — graph generation is not implemented.** `backend/scripts/build_graph.py:1` is a TODO-only stub. The checked-in graph works, but it cannot be regenerated from source data.
8. **Low — no API integration tests.** `backend/tests/test_routing.py` verifies routing only. Endpoint, database transaction, and frontend-backend behavior are not covered by automated tests.

No API key is committed or exposed in the frontend. `AGNES_API_KEY` is read only by `backend/app/config.py` and sent as a backend `Authorization: Bearer ...` header in `backend/app/services/agnes_client.py:44-45`. It must be kept server-side and the configured Agnes URL should use HTTPS.

The AI is **not** allowed to generate routes or coordinates:

- `backend/app/services/agnes_client.py:30-35` instructs Agnes not to suggest routes or output coordinates.
- `_parse_agnes_output` retains only triage fields.
- `backend/app/services/triage_validator.py` validates only the triage schema.
- Route nodes and coordinates come exclusively from `backend/data/road_graph.json` through `backend/app/services/routing.py`.

## 7. What is left

### (a) Must fix for a working live demo

| Priority item | Estimate |
|---|---|
| Confirm the actual Agnes endpoint, authentication, request body, response shape, and output parsing; remove the TODO and test against the real API. | Medium |
| Decide and implement behavior for custom reports when no cache/API is available, so the UI does not produce a 502 for a supported input. | Small |
| Run one complete browser workflow against a clean database: create incident -> triage -> review -> plan -> audit. | Medium |
| Verify the real Agnes API's retry behavior and ensure 4xx/5xx responses retry or fail with a clear actionable error. | Small |

### (b) Should do

| Priority item | Estimate |
|---|---|
| Validate `location_node_id` and `active_closure_ids` in review requests and return 422/409 for invalid IDs. | Small |
| Add API integration tests for create, triage, review, plan, audit, and evaluation. | Medium |
| Restrict CORS to the known frontend origin for deployed environments. | Small |
| Make database path resolution explicit and document/run from a stable project-relative location. | Small |
| Add a timeout/backoff strategy and avoid exposing provider error details unnecessarily. | Small |

### (c) Nice to have

| Priority item | Estimate |
|---|---|
| Implement `backend/scripts/build_graph.py` to regenerate/validate graph fixtures. | Medium |
| Add frontend component/end-to-end tests for loading, empty, error, and review transitions. | Medium |
| Add provider-specific structured output/schema enforcement instead of parsing free-form text. | Large |
| Add authentication and authorization for coordinator actions and evaluation runs. | Large |
| Add database migration/versioning rather than `CREATE TABLE IF NOT EXISTS` only. | Medium |

