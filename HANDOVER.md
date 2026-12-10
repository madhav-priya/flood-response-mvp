Last auto-updated: 2026-12-10T10:10:25Z

# Flood Response MVP - Handover

## Project overview

A coordinator-facing planner for text reports about flooding and roadblocks. The coordinator reviews an AI-generated triage, approves or edits it, and then requests a simulated response route. The AI only interprets the report; it must never generate routes or coordinates.

## Tech stack

- Frontend: React, Vite, React Router, Leaflet, and React Leaflet.
- Backend: FastAPI, Pydantic v2, and SQLite.
- Routing and evaluation dependencies: NetworkX and HTTPX.

## How to run locally

Backend, from `flood-response-mvp/backend`:

```powershell
uvicorn app.main:app --reload
```

Frontend, from `flood-response-mvp/frontend`:

```powershell
npm run dev
```

Copy `.env.example` to `.env` and set `AGNES_API_URL`, `AGNES_API_KEY`, `AGNES_MODEL`, `DB_PATH`, and `USE_CACHED_AGNES` as needed. The frontend reads `VITE_API_URL` from `frontend/.env.example`. The Agnes credentials are only needed once the Agnes client is implemented.

## Current status (MANUAL)

### Backend routers

- [x] `incidents.py` - incident creation, listing, detail, and scenario endpoints.
- [x] `triage.py` - persists validated live or cached Agnes suggestions.
- [x] `review.py` - approve, revise, or reject with an audit entry.
- [x] `plan.py` - approved-incident route-plan endpoint with deterministic route comparison.
- [x] `evaluation.py` - deterministic cached evaluation and result persistence endpoints.
- [x] `audit.py` - chronological incident audit endpoint.

### Backend services

- [x] `agnes_client.py` - structured Agnes requests, bounded retries, and scenario cache fallback; request format needs docs verification.
- [x] `triage_validator.py` - normalizes triage and marks missing or uncertain fields.
- [x] `routing.py` - graph-node matching and closure-aware versus baseline NetworkX routes.
- [x] `evaluator.py` - fixed-order, cache-backed triage and route metrics.
- [x] `audit_log.py` - writes audit entries with UTC timestamps.

### Backend data files

- [x] `road_graph.json` - connected synthetic graph with 30 nodes and 45 edges.
- [x] `closures.json` - six synthetic scenarios mapped to closed edge IDs.
- [x] `units.json` - three available response units with graph base nodes.
- [x] `test_cases.json` - ten synthetic reports with triage and route ground truth.
- [x] `agnes_cache.json` - cached triage results for all six scenarios.

### Frontend pages

- [x] `IncidentQueue.jsx` - lists incidents and synthetic scenarios; supports text-report submission.
- [x] `ReviewPage.jsx` - runs triage, edits coordinator fields, confirms closures, and approves or rejects.
- [x] `PlanPage.jsx` - compares deterministic closure-aware and baseline routes on the graph map.
- [x] `EvaluationPage.jsx` - runs and displays aggregate and per-case evaluation results.
- [x] `AuditPage.jsx` - shows chronological triage, review, and route audit entries.

### Frontend components

- [x] `MapView.jsx` - renders graph nodes, active closures, route polylines, and unit/incident markers.
- [x] `TriageCard.jsx` - displays uncertain fields and supports coordinator editing.
- [x] `StepProgress.jsx` - highlights the current report, triage, review, or route step.
- [x] `RouteToggle.jsx` - selects closure-aware, baseline, or combined route display.

## Folder structure

<!-- AUTO:TREE:START -->
```text
flood-response-mvp/
|-- .env.example
|-- .githooks/
|   `-- pre-commit
|-- .github/
|   `-- copilot-instructions.md
|-- .gitignore
|-- .vscode/
|   `-- tasks.json
|-- backend/
|   |-- app/
|   |   |-- __init__.py
|   |   |-- config.py
|   |   |-- db.py
|   |   |-- main.py
|   |   |-- models.py
|   |   |-- routers/
|   |   |   |-- __init__.py
|   |   |   |-- audit.py
|   |   |   |-- evaluation.py
|   |   |   |-- incidents.py
|   |   |   |-- plan.py
|   |   |   |-- review.py
|   |   |   `-- triage.py
|   |   |-- schemas.py
|   |   `-- services/
|   |       |-- __init__.py
|   |       |-- agnes_client.py
|   |       |-- audit_log.py
|   |       |-- evaluator.py
|   |       |-- routing.py
|   |       `-- triage_validator.py
|   |-- data/
|   |   |-- agnes_cache.json
|   |   |-- closures.json
|   |   |-- road_graph.json
|   |   |-- test_cases.json
|   |   `-- units.json
|   |-- requirements.txt
|   |-- scripts/
|   |   `-- build_graph.py
|   `-- tests/
|       `-- test_routing.py
|-- frontend/
|   |-- .env.example
|   |-- index.html
|   |-- package-lock.json
|   |-- package.json
|   |-- src/
|   |   |-- api/
|   |   |   `-- client.js
|   |   |-- App.jsx
|   |   |-- components/
|   |   |   |-- MapView.jsx
|   |   |   |-- RouteToggle.jsx
|   |   |   |-- StepProgress.jsx
|   |   |   `-- TriageCard.jsx
|   |   |-- main.jsx
|   |   |-- pages/
|   |   |   |-- AuditPage.jsx
|   |   |   |-- EvaluationPage.jsx
|   |   |   |-- IncidentQueue.jsx
|   |   |   |-- PlanPage.jsx
|   |   |   `-- ReviewPage.jsx
|   |   `-- styles/
|   |       `-- index.css
|   `-- vite.config.js
|-- HANDOVER.md
|-- README.md
`-- scripts/
    `-- update_handover.py
```
<!-- AUTO:TREE:END -->

## API endpoints

<!-- AUTO:API:START -->
| Method | Path | File |
| --- | --- | --- |
| GET | `/incidents/{incident_id}/audit` | `backend/app/routers/audit.py` |
| POST | `/evaluation/run` | `backend/app/routers/evaluation.py` |
| GET | `/evaluation/latest` | `backend/app/routers/evaluation.py` |
| GET | `/incidents` | `backend/app/routers/incidents.py` |
| POST | `/incidents` | `backend/app/routers/incidents.py` |
| GET | `/scenarios` | `backend/app/routers/incidents.py` |
| GET | `/incidents/{incident_id}` | `backend/app/routers/incidents.py` |
| GET | `/graph` | `backend/app/routers/plan.py` |
| POST | `/incidents/{incident_id}/plan` | `backend/app/routers/plan.py` |
| POST | `/incidents/{incident_id}/review` | `backend/app/routers/review.py` |
| POST | `/incidents/{incident_id}/triage` | `backend/app/routers/triage.py` |
<!-- AUTO:API:END -->

Health check: `GET /health` is defined in `backend/app/main.py` (outside the router scan).

## Database tables and columns

<!-- AUTO:DB:START -->
| Table | Columns |
| --- | --- |
| `incidents` | `id`, `report_text`, `scenario_id`, `status`, `created_at` |
| `triage_suggestions` | `id`, `incident_id`, `raw_json`, `parsed_json`, `uncertain_fields_json`, `processing_ms`, `used_cache`, `retries`, `error`, `created_at` |
| `reviews` | `id`, `incident_id`, `action`, `final_triage_json`, `note`, `created_at` |
| `route_plans` | `id`, `incident_id`, `unit_id`, `closure_aware_json`, `baseline_json`, `assumptions_json`, `created_at` |
| `audit_log` | `id`, `incident_id`, `event_type`, `actor`, `before_json`, `after_json`, `created_at` |
| `evaluation_runs` | `id`, `results_json`, `created_at` |
<!-- AUTO:DB:END -->

## Environment variables

<!-- AUTO:ENV:START -->
| Example file | Variable | Default or comment |
| --- | --- | --- |
| `.env.example` | `AGNES_API_URL` | `(empty)` |
| `.env.example` | `AGNES_API_KEY` | `(empty)` |
| `.env.example` | `AGNES_MODEL` | `(empty)` |
| `.env.example` | `DB_PATH` | `./app.db` |
| `.env.example` | `USE_CACHED_AGNES` | `false` |
| `frontend/.env.example` | `VITE_API_URL` | `http://localhost:8000` |
<!-- AUTO:ENV:END -->

## Frontend pages and components

<!-- AUTO:FRONTEND:START -->
| Category | File |
| --- | --- |
| Pages | `frontend/src/pages/AuditPage.jsx` |
| Pages | `frontend/src/pages/EvaluationPage.jsx` |
| Pages | `frontend/src/pages/IncidentQueue.jsx` |
| Pages | `frontend/src/pages/PlanPage.jsx` |
| Pages | `frontend/src/pages/ReviewPage.jsx` |
| Components | `frontend/src/components/MapView.jsx` |
| Components | `frontend/src/components/RouteToggle.jsx` |
| Components | `frontend/src/components/StepProgress.jsx` |
| Components | `frontend/src/components/TriageCard.jsx` |
<!-- AUTO:FRONTEND:END -->

## Last 15 git commits

<!-- AUTO:GIT:START -->
Git history unavailable (this folder has no readable Git history).
<!-- AUTO:GIT:END -->

## Key decisions (MANUAL)

- Keep the simulation bounded to a synthetic Bengaluru zone around Bellandur and Marathahalli.
- Accept text-only incident reports.
- Focus on floods and roadblocks only.
- Match report locations to graph nodes deterministically; route coordinates come only from graph data.
- Compare closure-aware routes with a shortest-path baseline.
- Use SQLite for application persistence.
- Target a hosted demo.
- Support a cached Agnes fallback when configured.
- The AI must not generate routes or coordinates; routing is deterministic application code.

## Known issues and next steps (MANUAL)

- Adapt the isolated Agnes request/response function to the official Agnes API documentation and verify live credentials.
- Review the synthetic graph, closures, and speed assumptions with the coordinator; they are not real road or traffic data.
- Confirm cached fallback behavior and hosted-demo environment configuration.

## Changelog (MANUAL)

- 2026-12-10, Copilot, Implemented the responsive React coordinator dashboard, API client, triage/review workflow, map route comparison, evaluation and audit views, `frontend/src/App.jsx`, `frontend/src/api/client.js`, `frontend/src/components/MapView.jsx`, `frontend/src/components/RouteToggle.jsx`, `frontend/src/components/StepProgress.jsx`, `frontend/src/components/TriageCard.jsx`, `frontend/src/pages/AuditPage.jsx`, `frontend/src/pages/EvaluationPage.jsx`, `frontend/src/pages/IncidentQueue.jsx`, `frontend/src/pages/PlanPage.jsx`, `frontend/src/pages/ReviewPage.jsx`, `frontend/src/styles/index.css`, `HANDOVER.md`.
- 2026-12-10, Copilot, Implemented Agnes triage with cache fallback, deterministic routing/evaluation, synthetic scenarios, and routing tests, `backend/app/services/agnes_client.py`, `backend/app/services/routing.py`, `backend/app/services/evaluator.py`, `backend/app/routers/triage.py`, `backend/app/routers/plan.py`, `backend/app/schemas.py`, `backend/app/db.py`, `backend/app/services/triage_validator.py`, `backend/app/services/audit_log.py`, `backend/data/road_graph.json`, `backend/data/closures.json`, `backend/data/units.json`, `backend/data/test_cases.json`, `backend/data/agnes_cache.json`, `backend/tests/test_routing.py`, `HANDOVER.md`.
- 2026-12-10, Copilot, Added the self-maintaining handover and repository guidance, `HANDOVER.md`, `scripts/update_handover.py`, `.githooks/pre-commit`, `.vscode/tasks.json`, `.github/copilot-instructions.md`, `README.md`.
