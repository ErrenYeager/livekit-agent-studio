from contextlib import asynccontextmanager
import logging
from typing import AsyncIterator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.db.init_db import init_db
from app.routers.agents import router as agents_router
from app.routers.calls import router as calls_router
from app.routers.dispatch_rules import router as dispatch_rules_router
from app.routers.documents import router as documents_router
from app.routers.health import router as health_router
from app.routers.models import router as models_router
from app.routers.providers import router as providers_router
from app.routers.sip_trunks import router as sip_trunks_router

logger = logging.getLogger(__name__)
settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Ensure DB extension & tables exist on startup when Postgres is reachable."""
    try:
        await init_db()
    except Exception as exc:
        logger.warning("Skipping auto init_db on startup (DB unreachable): %s", exc)
    yield


app = FastAPI(
    title="LiveKit Telephony & Agent Studio API",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health_router)
app.include_router(models_router)
app.include_router(agents_router)
app.include_router(calls_router)
app.include_router(documents_router)
app.include_router(providers_router)
app.include_router(sip_trunks_router)
app.include_router(dispatch_rules_router)
