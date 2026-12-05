from fastapi import APIRouter
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

from app.config import get_settings
from app.services.livekit_client import check_livekit_health

router = APIRouter(prefix="/api", tags=["health"])


async def _check_database() -> dict:
    """Check PostgreSQL + pgvector connectivity."""
    settings = get_settings()
    engine = create_async_engine(settings.database_url, pool_pre_ping=True)
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
            ext_row = await conn.execute(
                text("SELECT 1 FROM pg_extension WHERE extname = 'vector'")
            )
            pgvector_enabled = ext_row.scalar_one_or_none() == 1
        return {
            "status": "ok",
            "pgvector": pgvector_enabled,
            "error": None,
        }
    except Exception as exc:
        return {
            "status": "unreachable",
            "pgvector": False,
            "error": str(exc),
        }
    finally:
        await engine.dispose()


@router.get("/health")
async def health_check() -> dict:
    """Return LiveKit Server, LiveKit SIP, and Database health status."""
    livekit_status = await check_livekit_health()
    db_status = await _check_database()

    overall = (
        "ok"
        if livekit_status["server"]["status"] == "ok"
        and livekit_status["sip"]["status"] == "ok"
        else "degraded"
    )

    return {
        "status": overall,
        "livekit": livekit_status,
        "database": db_status,
    }
