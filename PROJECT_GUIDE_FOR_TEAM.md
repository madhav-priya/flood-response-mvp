# Flood Response MVP — Team Guide

## 1. What the project does

This project helps an emergency coordinator handle flood and roadblock reports.

It takes a text report, asks Agnes AI to understand the report, lets a human coordinator check and correct the result, and then calculates a safer simulated route around closed roads.

The project is a demo/simulation. It does not dispatch real rescue teams, provide live navigation, or replace a human decision-maker.

## 2. Simple working procedure

```text
Incident report
      ↓
Agnes AI reads the text
      ↓
Structured triage suggestion
      ↓
Coordinator reviews or edits it
      ↓
Backend matches the location to the road graph
      ↓
NetworkX calculates two routes
      ↓
Map shows the route and closed roads
      ↓
Audit page keeps the history
```

### Step-by-step flow

1. The coordinator creates an incident by entering a report or selecting a demo scenario.
2. The incident first has the status `new`.
3. The coordinator clicks **Run Agnes Triage**.
4. Agnes extracts the important fields: hazard type, severity, location, whether the road is blocked, blocked road names, evidence quote, confidence, and uncertain fields.
5. The result is displayed in the triage card. Uncertain fields are clearly marked.
6. The coordinator approves the result or revises it. The coordinator also selects the graph location and active road closures.
7. Only after approval, the backend creates the route plan.
8. The routing service chooses an available response unit and calculates:
   - a closure-aware route, which avoids closed roads;
   - a baseline route, which shows what the shortest route would have been without closures.
9. The plan page shows the unit, distance, ETA, assumptions, closed roads, and route lines on the map.
10. The audit page shows the original Agnes result, coordinator changes, and route-planning event.

## 3. Technology used

### Frontend

- **React** — builds the dashboard and reusable screens.
- **Vite** — runs the frontend locally and creates the production build.
- **React Router** — handles the pages and navigation.
- **Leaflet + React Leaflet** — displays the road graph, incident, unit, closures, and routes on a map.

### Backend

- **Python** — main backend language.
- **FastAPI** — provides the API endpoints used by the frontend.
- **Pydantic** — validates and normalizes data, especially Agnes output.
- **SQLite** — stores incidents, triage results, reviews, route plans, and audit history.
- **NetworkX** — calculates shortest paths on the road network.
- **HTTPX** — sends the server-side request to Agnes.
- **python-dotenv** — reads local configuration from `.env`.

### Data and supporting tools

- **OpenStreetMap road data** — used for the clipped Bellandur–Marathahalli driving graph.
- JSON files — store demo units, closures, evaluation cases, and cached Agnes responses.
- **Uvicorn** — runs the FastAPI server.

## 4. How Agnes AI integration works

Agnes is used only for understanding the incident report. It does not decide the route.

### Agnes request

The backend sends Agnes two messages:

- a system instruction explaining the triage task and required JSON format;
- the incident report entered by the coordinator.

The instruction asks Agnes to return only these useful fields:

```text
hazard_type
severity
location_text
road_blocked
blocked_roads
supporting_quote
confidence
uncertain_fields
```

The prompt also tells Agnes:

- do not invent information;
- use `null` when something is unknown;
- mention uncertain fields;
- do not suggest routes;
- do not output coordinates.

### Agnes response processing

1. Agnes returns JSON text.
2. The backend extracts only the supported triage fields.
3. Pydantic validation checks the values and fills missing or invalid fields with safe defaults such as `unknown` or `null`.
4. Low-confidence and missing fields are added to `uncertain_fields`.
5. The validated result is saved in SQLite.
6. The original output is also saved for audit and comparison.

### Live, cached, and fallback modes

- **Live Agnes**: used when the Agnes URL, key, and model are configured in the backend `.env` file.
- **Cached demo**: used for the fixed demo scenarios, so the presentation can work consistently without a live request.
- **Rule fallback**: if Agnes is unavailable and there is no matching cached scenario, the app makes only conservative keyword matches and labels the result as a fallback.

The Agnes key stays on the backend. It is never placed in the frontend or shared in the browser.

## 5. What Agnes does and does not do

| Agnes does | Agnes does not do |
|---|---|
| Understand the report text | Generate a route |
| Identify flood/roadblock type | Generate coordinates |
| Estimate severity | Choose the response unit alone |
| Extract location wording | Dispatch a real team |
| Identify blocked road names | Replace coordinator approval |
| Show confidence and uncertainty | Provide live traffic/navigation |

This separation is important: AI helps with interpretation, while the application code makes the routing decision from controlled graph data.

## 6. Main pages to explain

### Incident Queue

Shows existing incidents and allows a new text report or demo scenario to be created.

### Review / Triage page

Runs Agnes, displays the suggested fields, highlights uncertainty, and allows the coordinator to approve or revise the result.

### Plan page

Shows the selected response unit and compares the closure-aware route with the baseline route.

### Audit page

Shows what Agnes suggested, what the coordinator changed, and when route planning happened.

### Evaluation page

Runs the fixed demo cases and shows accuracy and routing metrics. These are fixture/demo metrics, not a live production benchmark.

## 7. Suggested presentation demonstration

Use one flood scenario with a known road closure.

1. Open **Incident Queue**.
2. Select a demo flood scenario or enter a short report such as: “Floodwater is blocking the road near Bellandur; vehicles cannot pass.”
3. Create the incident.
4. Open the incident and run Agnes triage.
5. Explain the returned hazard, severity, location, road status, evidence quote, and confidence.
6. Point out that the result is a suggestion, not the final decision.
7. Edit one field or confirm the values, select the location node, select the active closure, and approve.
8. Open the plan.
9. Toggle between the closure-aware and baseline routes. Explain why the closure-aware route may be longer but safer.
10. Open the audit page and show that the original Agnes output and coordinator decision were preserved.
11. If time remains, open Evaluation to show the fixed test results.

## 8. One-minute explanation for teammates

“Our project is a flood-response coordination simulator. A coordinator enters a text report. Agnes AI reads the report and converts it into structured information such as hazard type, severity, location, and road status. The coordinator checks and approves that information. After approval, our backend matches the location to a road graph and NetworkX calculates a route that avoids active closures. The frontend shows the incident, triage result, route comparison, and audit history. Agnes is used for text understanding only; routes and coordinates always come from our controlled graph and routing code.”

## 9. Running the project locally

Requirements: Python 3.12+, Node.js 20+, and npm.

From the `flood-response-mvp` folder:

```powershell
.\setup.ps1
.\start-local.ps1
```

Open:

- Frontend: `http://127.0.0.1:5173`
- API documentation: `http://127.0.0.1:8000/docs`

For live Agnes, configure `AGNES_API_URL`, `AGNES_API_KEY`, and `AGNES_MODEL` in the backend `.env`. For a reliable offline presentation, use the cached demo scenarios.

## 10. Important demo notes

- The road data, closures, units, and evaluation cases are demo data.
- Route ETA uses graph length and an assumed speed; it is not live traffic data.
- The system requires human review before planning.
- Keep the Agnes key private and server-side.
- If the map background is blank, the route and graph overlay may still be available; the current basemap provider needs a supported key/configuration.

