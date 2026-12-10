import json
import uuid
from contextlib import closing
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter
from fastapi import HTTPException

from app.db import get_conn, row_to_dict
from app.schemas import EvaluationSummary
from app.services.evaluator import run_all

router = APIRouter()


def _utc_now() -> str:
    """Return the current UTC time as an ISO 8601 string."""
    return datetime.now(timezone.utc).isoformat()


@router.post("/evaluation/run")
def run_evaluation() -> dict[str, Any]:
    """Run and save evaluation results for all configured test cases."""
    try:
        results = run_all()
    except NotImplementedError as exc:
        raise HTTPException(status_code=501, detail=str(exc)) from exc

    saved = {
        "id": str(uuid.uuid4()),
        "results_json": json.dumps(results, ensure_ascii=False),
        "created_at": _utc_now(),
    }
    with closing(get_conn()) as connection, connection:
        connection.execute(
            """
            INSERT INTO evaluation_runs (id, results_json, created_at)
            VALUES (:id, :results_json, :created_at)
            """,
            saved,
        )
    return {
        "id": saved["id"],
        "results": results,
        "created_at": saved["created_at"],
    }


@router.get("/evaluation/latest", response_model=EvaluationSummary)
def latest_evaluation() -> dict[str, Any]:
    """Return the most recently saved evaluation run."""
    with closing(get_conn()) as connection:
        result = row_to_dict(
            connection.execute(
                "SELECT * FROM evaluation_runs ORDER BY created_at DESC LIMIT 1"
            ).fetchone()
        )
    if result is None:
        raise HTTPException(status_code=404, detail="No evaluation run is available.")
    return {
        "id": result["id"],
        "results": json.loads(result["results_json"]),
        "created_at": result["created_at"],
    }
