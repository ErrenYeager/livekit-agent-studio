import os
from pathlib import Path

from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parents[1]
load_dotenv(ROOT_DIR / ".env")


def get_backend_url() -> str:
    """Return the FastAPI control-plane base URL."""
    return os.getenv("BACKEND_API_URL", "http://127.0.0.1:8000").rstrip("/")
