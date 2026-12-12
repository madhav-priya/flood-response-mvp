import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()

AGNES_API_URL = os.getenv(
    "AGNES_API_URL", "https://apihub.agnes-ai.com/v1/chat/completions"
).strip()
AGNES_API_KEY = os.getenv("AGNES_API_KEY", "")
AGNES_MODEL = os.getenv("AGNES_MODEL", "agnes-3.0-flash").strip()
_database_setting = os.getenv("DB_PATH", "app.db").strip()
if _database_setting == ":memory:":
    DB_PATH = _database_setting
else:
    _database_path = Path(_database_setting).expanduser()
    if not _database_path.is_absolute():
        _database_path = Path(__file__).resolve().parents[1] / _database_path
    DB_PATH = str(_database_path.resolve())
FRONTEND_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "FRONTEND_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",")
    if origin.strip()
]
USE_CACHED_AGNES = os.getenv("USE_CACHED_AGNES", "false").strip().lower() in {
    "1",
    "true",
    "yes",
    "on",
}
