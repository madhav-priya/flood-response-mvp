# RescueMind

RescueMind is a coordinator-facing decision-support system for flood and roadblock reports. It turns text reports into structured triage suggestions, preserves coordinator edits, and compares deterministic routes over a clipped OpenStreetMap network in the Bellandur-Marathahalli area(demo purposes)

The application is a simulation with synthetic incidents, closures, and response units. It does not dispatch responders, replace human judgment, or provide live operational navigation.

## What it does

- Creates incidents from text reports or fixed demonstration scenarios.
- Uses Agnes only to extract structured triage fields and uncertainty from report text.
- Requires a coordinator to review, revise, approve, or reject the triage.
- Matches the approved location to a graph node controlled by the application.
- Computes closure-aware and baseline shortest-path routes with NetworkX.
- Records triage, review, route planning, and audit history in SQLite.
- Runs fixed evaluation cases for development and demonstration checks.

## Human-controlled workflow

```text
Text report
    |
    v
Model-assisted extraction (Agnes)
    |
    v
Coordinator review and revision
    |
    v
Deterministic location and closure selection
    |
    v
Closure-aware route vs. baseline route
    |
    v
Human dispatch decision outside the application
```

Agnes can identify hazard type, severity, location wording, blocked-road names, supporting evidence, confidence, and uncertain fields. It cannot generate routes or coordinates.

The backend routing code exclusively derives nodes and coordinates from the checked-in road graph and chooses a simulated unit deterministically. Approval is the final step in the application before route planning.

## Implemented features

- **Incident queue:** text submission, scenario selection, status tracking, and incident details.
- **Triage review:** live Agnes calls, exact-scenario cache, conservative fallback, uncertainty indicators, and coordinator editing.
- **Graph route planning:** closure-aware and baseline routes with distance, ETA, selected unit, active closures, and no-path handling.
- **Map comparison:** Leaflet overlays for graph nodes, closures, routes, incident locations, and response units.
- **Audit trail:** preserved original extraction and chronological coordinator and route decisions.
- **Evaluation:** fixed synthetic cases, aggregate metrics, and per-case results.
- **Landing overview:** scroll-based product overview with a read-only synthetic preview.

## Architecture

```text
React + Vite + Leaflet
        |
        | REST / JSON
        v
FastAPI + Pydantic
        |
        +-- Agnes HTTP client -> extraction
        +-- SQLite -> incidents, reviews, plans, audit
        +-- NetworkX -> deterministic routing
        +-- JSON fixtures -> graph, closures, units, scenarios
```

The backend is the single source of truth for API request and response shapes in `backend/app/schemas.py`. It also initializes SQLite, seeds fixture incidents when the database is empty, and exposes Swagger documentation.

## Technology

| Area | Technologies |
| --- | --- |
| Frontend | React 18, Vite 6, React Router 7, Leaflet, React Leaflet, Tailwind CSS, Framer Motion |
| Backend | Python 3.12+, FastAPI, Pydantic v2, HTTPX, NetworkX, SQLite |
| Triage integration | Agnes chat-completions API, cached fixture responses, keyword fallback |
| Road data | Clipped OpenStreetMap driving extract for Bellandur-Marathahalli |
| Development | PowerShell setup and launch scripts, Vite, Uvicorn, pytest |

The checked-in OSM graph contains 7,875 nodes and 15,080 directed edges. It remains demonstration data and does not represent live road conditions.

## Local setup

Requirements:

- Windows with PowerShell
- Python 3.12 or newer
- Node.js 20 or newer
- npm

From the repository root:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\setup.ps1
.\start-local.ps1
```

The setup script creates `backend/.venv`, installs backend requirements, runs `npm ci`, and creates the root `.env` from `.env.example`. The launcher starts loopback-only API and frontend processes.

- Frontend: http://127.0.0.1:5173
- API documentation: http://127.0.0.1:8000/docs
- API health check: http://127.0.0.1:8000/health

To stop the app, close the two PowerShell server windows.

## Configuration

Configure these root `.env` values for live triage:

| Variable | Purpose |
| --- | --- |
| `AGNES_API_URL` | HTTPS chat-completions endpoint |
| `AGNES_API_KEY` | Server-side API credential |
| `AGNES_MODEL` | Agnes model name |
| `DB_PATH` | SQLite database path |
| `USE_CACHED_AGNES` | Enables cached scenario responses |
| `FRONTEND_ORIGINS` | Comma-separated local CORS origins |

`VITE_API_URL` belongs in `frontend/.env` and defaults to `http://localhost:8000`.

Keep credentials in `.env` only. Do not place the Agnes key in frontend variables or commit it.

## Manual development commands

Backend:

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m uvicorn app.main:app --reload --host 127.0.0.1
```

Frontend:

```powershell
cd frontend
npm ci
npm run dev -- --host 127.0.0.1
```

## Testing and validation

Run the backend suite from the repository root:

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest
```

Build the frontend from `frontend`:

```powershell
npm run build
```

Current verification covers routing, cache isolation, Agnes retries and fallback behavior, API workflow stages, review validation, security checks, and frontend production builds. The evaluation screen uses fixed synthetic test cases and must not be interpreted as a live benchmark or production accuracy estimate.

## Safety and limitations

- All graph geometry, closures, units, travel speeds, and incidents are demonstration data.
- Travel time uses a fixed assumed speed rather than live traffic.
- The route plan is simulated and must not be used for real navigation or dispatch.
- Exact demo scenarios can use cached Agnes output; custom reports require live triage or a compatible offline rule path.
- The external map basemap is not guaranteed to render because tile-provider configuration may be unavailable. The OSM graph overlay remains usable when the basemap is blank.
- Human coordinator approval and dispatch authorization are required outside the system.

## Roadmap

- Expand text extraction to a fuller flood-photo and document triage workflow.
- Add open hospital-capacity matching and what-if planning exercises.
- Harden hosted deployment, provider configuration, authentication, and CORS controls.
- Add graph regeneration and integrity validation tooling.
- Improve API integration tests and operational observability.

These items are future work unless their implementation is explicitly recorded in `HANDOVER.md`.

## Team

- Ishwar Gulati
- Madhav Priya
- Shriya Sunil
- Shreeya S Kulkarni

## Project status

See `HANDOVER.md` for the implementation checklist, API inventory, database schema, environment variables, known issues, and handover changelog.
