Last updated: 2026-12-12

# Flood Response MVP - Handover

## Project overview

A coordinator-facing planner for text reports about flooding and roadblocks. The coordinator reviews an AI-generated triage, approves or edits it, and then requests a simulated response route. The AI only interprets the report; it must never generate routes or coordinates.

## Tech stack

- Frontend: React, Vite, React Router, Leaflet, and React Leaflet.
- Backend: FastAPI, Pydantic v2, and SQLite.
- Routing and evaluation dependencies: NetworkX and HTTPX.

## How to run locally

Windows setup is automated from the repository root with `.\setup.ps1`. It creates `backend/.venv`, installs Python requirements and the frontend lockfile, and creates the ignored `.env` from `.env.example` once. Start both loopback-only development servers with `.\start-local.ps1`; open `http://127.0.0.1:5173`. The API docs are at `http://127.0.0.1:8000/docs`. Close the two PowerShell server windows to stop them.

The scripts require Python 3.12+ and Node.js 20+. They prefer Python 3.12 when available and otherwise use the active Python if it meets the minimum version. They do not expose the service to other computers on the network.

Backend, from `flood-response-mvp/backend`:

```powershell
uvicorn app.main:app --reload
```

Frontend, from `flood-response-mvp/frontend`:

```powershell
npm run dev
```

Setup creates `.env` from `.env.example`; configure the Agnes URL, key, and model there for live triage. Never commit or share `.env` or put the Agnes key in frontend variables. The key is required by the official Agnes API and remains server-side. `DB_PATH` is resolved by the backend configuration.

## Active work (2026-12-12)

- [x] Add repeatable Windows setup for the Python virtual environment and `npm ci`.
- [x] Add a local launcher that binds both servers to `127.0.0.1`.
- [x] Run `setup.ps1`; it created the local Python environment, `.env`, and frontend dependencies successfully.
- [x] Backend regression suite passes (14/14), including a full mocked incident-to-audit API workflow, routing, cache isolation, Agnes retries, CORS, and review validation.
- [x] Frontend production build succeeds after `npm ci`.
- [x] Frontend `npm audit` and `npm audit --omit=dev` both report 0 vulnerabilities.
- [x] Pin the verified Python dependency set in `backend/requirements.txt` and confirm `pip check` finds no broken requirements.
- [x] Upgrade React Router to 7.18.7 after npm reported advisories on v6; React 18 and Node 20 are supported by the selected v7 compatibility path.
- [x] Configure the documented Agnes chat-completions adapter, HTTPS-only endpoint, key requirement, current endpoint/model defaults, bounded 429/5xx and invalid-output retries.
- [x] Label live Agnes, exact-fixture cached demo, and offline rule fallback separately; custom reports cannot use cached fixture output.
- [x] Validate triage resolution and graph node/closure IDs before approval; validate report size and restrict CORS to configured local origins.
- [x] Exercise the full incident-to-route-and-audit workflow with mocked live triage; all API stages pass.
- [x] Complete a browser-level custom-report workflow with live Agnes triage, coordinator revision, simulated route planning, and audit history.
- [x] Replace the synthetic road graph in routing and `/graph` with the clipped OSM driving graph; retain demo closures and demo unit locations snapped to OSM nodes.
- [x] Validate the connected OSM network and run backend workflow tests (14/14) plus frontend production build.
- OSM extract: `backend/data/road_graph_osm.json` (7,875 nodes, 15,080 directed edges; bounded Bellandur–Marathahalli driving network). Source: OpenStreetMap contributors via Geofabrik Southern Zone extract; ODbL attribution required. `backend/data/southern-zone.osm.pbf` is local-only and ignored because it is 561 MB. Recreate the graph with `backend/scripts/clip_osm.py` after obtaining that Geofabrik PBF. ETA uses a fixed 25 km/h assumption; demo closures and units are not real.
- [x] Verify the UI labels the actual Agnes response `LIVE AGNES RESPONSE` and preserves the live output beside the coordinator revision in the audit.
- [x] Verify live Agnes authentication and response handling through the browser workflow using the local ignored `.env` key; the key was not printed or committed.
- [ ] Restore map tiles by configuring a supported basemap provider/key or adding a no-tile graph fallback. Browser inspection showed CARTO returning `API KEY REQUIRED`; the current graph overlay only draws active closures and computed routes, so the map background appears blank without tiles.

The Agnes API key exists only in the ignored local `.env`; it was not printed or committed. During the browser workflow, a custom report received a response labeled `LIVE AGNES RESPONSE`. Synthetic scenario fixtures, cached suggestions, and rule-based fallback remain separately labeled. Do not send the key through chat or commit it.

The evaluation screen runs the checked-in cached synthetic cases; its accuracy values are fixture/demo metrics, not live Agnes benchmarks. The route planner uses the checked-in synthetic graph and unit fixtures, so it does not dispatch responders or provide operational navigation.

## Current status (MANUAL)

### Backend routers

- [x] `incidents.py` - incident creation, listing, detail, and scenario endpoints.
- [x] `triage.py` - persists validated live or cached Agnes suggestions.
- [x] `review.py` - approve, revise, or reject with an audit entry.
- [x] `plan.py` - approved-incident route-plan endpoint with deterministic route comparison.
- [x] `evaluation.py` - deterministic cached evaluation and result persistence endpoints.
- [x] `audit.py` - chronological incident audit endpoint.

### Backend services

- [x] `agnes_client.py` - documented Agnes chat-completions request, bounded retries, exact-report fixture cache, and explicit offline fallback. Live authentication and UI response handling were verified in the browser workflow.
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

- The app currently renders the clipped OpenStreetMap road geometry directly, without an external tile basemap. Confirm whether a tile provider is needed for the hosted demo; the local graph remains available without one.
- Confirm hosted-demo environment configuration and secrets handling before deployment; the live Agnes check used the local ignored `.env` only.
- Review the synthetic graph, closures, and speed assumptions with the coordinator; they are not real road or traffic data.
- Confirm cached fallback behavior and hosted-demo environment configuration.

## Changelog (MANUAL)

- 2026-12-12, Codex, Fixed coordinator review selection by separating graph search from Agnes location text and adding click-to-snap selection within 180 m of an OSM road node; added no-match guidance, save confirmation, and route-view state. Browser verified create → live Agnes triage → graph node selection → review save → OSM route plan → audit history. A clearly tagged `TEST WORKFLOW ONLY` synthetic incident remains in local SQLite, `frontend/src/pages/ReviewPage.jsx`, `frontend/src/components/MapView.jsx`, `frontend/src/components/HudPanels.jsx`.
- 2026-12-12, Codex, Added an editorial RescueMind landing page with scroll-synchronized triage and route stages using a read-only synthetic preview computed from the clipped Bellandur–Marathahalli OSM graph; `/graph` now returns the graph's zone name, and the live incident workflow remains at `/console`, `frontend/src/pages/LandingPage.jsx`, `frontend/src/styles/landing.css`, `frontend/src/components/MapView.jsx`, `backend/app/routers/plan.py`.
- 2026-12-12, Codex, Verified a full browser workflow using a custom report and live Agnes triage, coordinator correction, simulated route planning, and audit history. Identified the blank map's CARTO `API KEY REQUIRED` response; deferred map changes as requested.
- 2026-12-10, Copilot, Implemented the responsive React coordinator dashboard, API client, triage/review workflow, map route comparison, evaluation and audit views, `frontend/src/App.jsx`, `frontend/src/api/client.js`, `frontend/src/components/MapView.jsx`, `frontend/src/components/RouteToggle.jsx`, `frontend/src/components/StepProgress.jsx`, `frontend/src/components/TriageCard.jsx`, `frontend/src/pages/AuditPage.jsx`, `frontend/src/pages/EvaluationPage.jsx`, `frontend/src/pages/IncidentQueue.jsx`, `frontend/src/pages/PlanPage.jsx`, `frontend/src/pages/ReviewPage.jsx`, `frontend/src/styles/index.css`, `HANDOVER.md`.
- 2026-12-10, Copilot, Implemented Agnes triage with cache fallback, deterministic routing/evaluation, synthetic scenarios, and routing tests, `backend/app/services/agnes_client.py`, `backend/app/services/routing.py`, `backend/app/services/evaluator.py`, `backend/app/routers/triage.py`, `backend/app/routers/plan.py`, `backend/app/schemas.py`, `backend/app/db.py`, `backend/app/services/triage_validator.py`, `backend/app/services/audit_log.py`, `backend/data/road_graph.json`, `backend/data/closures.json`, `backend/data/units.json`, `backend/data/test_cases.json`, `backend/data/agnes_cache.json`, `backend/tests/test_routing.py`, `HANDOVER.md`.
- 2026-12-10, Copilot, Added the self-maintaining handover and repository guidance, `HANDOVER.md`, `scripts/update_handover.py`, `.githooks/pre-commit`, `.vscode/tasks.json`, `.github/copilot-instructions.md`, `README.md`.
