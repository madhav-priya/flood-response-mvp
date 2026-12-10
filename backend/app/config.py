import os

from dotenv import load_dotenv

load_dotenv()

AGNES_API_URL = os.getenv("AGNES_API_URL", "")
AGNES_API_KEY = os.getenv("AGNES_API_KEY", "")
AGNES_MODEL = os.getenv("AGNES_MODEL", "")
DB_PATH = os.getenv("DB_PATH", "./app.db")
USE_CACHED_AGNES = os.getenv("USE_CACHED_AGNES", "false").strip().lower() in {
    "1",
    "true",
    "yes",
    "on",
}
