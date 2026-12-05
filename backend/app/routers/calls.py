from datetime import datetime, timezone

from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import CallLog
from app.db.session import get_db
from app.schemas.call import CallLogCreate, CallLogRead

router = APIRouter(prefix="/api/calls", tags=["calls"])


@router.post("/log", response_model=CallLogRead, status_code=status.HTTP_201_CREATED)
async def create_call_log(
    payload: CallLogCreate, db: AsyncSession = Depends(get_db)
) -> CallLog:
    """Persist a completed call session log and transcript from the agent worker."""
    now = datetime.now(timezone.utc)
    row = CallLog(
        room_name=payload.room_name,
        agent_id=payload.agent_id,
        caller_number=payload.caller_number,
        called_number=payload.called_number,
        sip_trunk_id=payload.sip_trunk_id,
        started_at=payload.started_at or now,
        ended_at=payload.ended_at or now,
        transcript=payload.transcript,
    )
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return row


@router.get("/logs", response_model=list[CallLogRead])
async def list_call_logs(
    limit: int = 50, db: AsyncSession = Depends(get_db)
) -> list[CallLog]:
    """Return recent call logs ordered newest-first."""
    rows = (
        await db.execute(
            select(CallLog).order_by(CallLog.started_at.desc()).limit(min(limit, 200))
        )
    ).scalars().all()
    return list(rows)
