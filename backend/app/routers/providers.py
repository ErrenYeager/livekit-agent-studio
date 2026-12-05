from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import ProviderConfig
from app.db.session import get_db
from app.schemas.provider import ProviderRead, ProviderUpsert

router = APIRouter(prefix="/api/providers", tags=["providers"])


def _to_read(row: ProviderConfig) -> ProviderRead:
    return ProviderRead(
        id=row.id,
        provider=row.provider,
        display_name=row.display_name,
        base_url=row.base_url,
        has_api_key=bool(row.api_key),
        is_enabled=row.is_enabled,
        extra_config=row.extra_config,
        updated_at=row.updated_at,
    )


@router.get("", response_model=list[ProviderRead])
async def list_providers(db: AsyncSession = Depends(get_db)) -> list[ProviderRead]:
    """List UI-configured provider overrides (API keys are masked)."""
    rows = (await db.execute(select(ProviderConfig).order_by(ProviderConfig.provider))).scalars().all()
    return [_to_read(r) for r in rows]


@router.put("/{provider}", response_model=ProviderRead)
async def upsert_provider(
    provider: str, payload: ProviderUpsert, db: AsyncSession = Depends(get_db)
) -> ProviderRead:
    """Create or update a provider configuration override."""
    row = (
        await db.execute(select(ProviderConfig).where(ProviderConfig.provider == provider))
    ).scalar_one_or_none()

    if row is None:
        row = ProviderConfig(
            provider=provider,
            display_name=payload.display_name,
            base_url=payload.base_url,
            api_key=payload.api_key or "",
            is_enabled=payload.is_enabled,
            extra_config=payload.extra_config,
        )
        db.add(row)
    else:
        row.display_name = payload.display_name
        row.base_url = payload.base_url
        if payload.api_key is not None:
            row.api_key = payload.api_key
        row.is_enabled = payload.is_enabled
        row.extra_config = payload.extra_config

    await db.commit()
    await db.refresh(row)
    return _to_read(row)
