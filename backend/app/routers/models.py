from fastapi import APIRouter
from sqlalchemy import select

from app.db.models import ProviderConfig
from app.db.session import async_session_maker
from app.services.model_catalog import get_model_catalog

router = APIRouter(prefix="/api/models", tags=["models"])


@router.get("/catalog")
async def read_model_catalog() -> dict:
    """Return available STT, LLM, TTS, and STS providers/models and key status."""
    db_configured: set[str] = set()
    try:
        async with async_session_maker() as db:
            rows = (
                await db.execute(
                    select(ProviderConfig).where(ProviderConfig.is_enabled.is_(True))
                )
            ).scalars().all()
            for row in rows:
                if row.api_key or row.base_url:
                    db_configured.add(row.provider)
    except Exception:
        # Allow catalog to work even if Postgres has not been started yet
        pass

    return get_model_catalog(db_configured)
