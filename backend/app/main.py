import json
import uuid
from contextlib import asynccontextmanager, closing
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, AsyncGenerator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import FRONTEND_ORIGINS
from app.db import get_conn, init_db
from app.routers import audit, evaluation, incidents, plan, review, triage

DATA_DIR = Path(__file__).resolve().parents[1] / "data"


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncGenerator[None, None]:
    """Initialize storage and seed synthetic reports at application startup."""
    init_db()
    _seed_demo_incidents()
    yield


app = FastAPI(title="Flood Response MVP", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=FRONTEND_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(incidents.router, tags=["incidents"])
app.include_router(triage.router, tags=["triage"])
app.include_router(review.router, tags=["review"])
app.include_router(plan.router, tags=["plan"])
app.include_router(evaluation.router, tags=["evaluation"])
app.include_router(audit.router, tags=["audit"])


def _utc_now() -> str:
    """Return the current UTC time as an ISO 8601 string."""
    return datetime.now(timezone.utc).isoformat()


def _seed_demo_incidents() -> None:
    """Seed report fixtures only when the incident table is empty."""
    fixture_path = DATA_DIR / "test_cases.json"
    if not fixture_path.exists():
        return

    scenarios: Any = json.loads(fixture_path.read_text(encoding="utf-8"))
    if not isinstance(scenarios, list):
        return

    with closing(get_conn()) as connection, connection:
        if connection.execute("SELECT 1 FROM incidents LIMIT 1").fetchone():
            return

        for scenario in scenarios:
            if not isinstance(scenario, dict):
                continue
            report_text = scenario.get("report_text") or scenario.get("report")
            if not isinstance(report_text, str) or not report_text.strip():
                continue
            connection.execute(
                """
                INSERT INTO incidents (id, report_text, scenario_id, status, created_at)
                VALUES (?, ?, ?, 'new', ?)
                """,
                (
                    str(scenario.get("incident_id") or uuid.uuid4()),
                    report_text,
                    scenario.get("scenario_id") or scenario.get("id"),
                    _utc_now(),
                ),
            )


@app.get("/health")
def health() -> dict[str, str]:
    """Report that the API process is responsive."""
    return {"status": "ok"}
