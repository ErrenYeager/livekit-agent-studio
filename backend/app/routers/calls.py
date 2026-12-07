from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from google.protobuf.json_format import MessageToDict
from livekit import api
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.models import CallLog
from app.db.session import get_db
from app.schemas.call import CallLogCreate, CallLogRead
from app.services.livekit_client import get_livekit_api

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
        transfer_events=payload.transfer_events,
    )
    db.add(row)
    await db.commit()
    result = await db.execute(
        select(CallLog).options(selectinload(CallLog.agent)).where(CallLog.id == row.id)
    )
    return result.scalar_one()


@router.get("/logs", response_model=list[CallLogRead])
async def list_call_logs(
    limit: int = 50,
    agent_id: UUID | None = None,
    db: AsyncSession = Depends(get_db),
) -> list[CallLog]:
    """Return recent call logs ordered newest-first, optionally filtered by agent."""
    stmt = (
        select(CallLog)
        .options(selectinload(CallLog.agent))
        .order_by(CallLog.started_at.desc())
        .limit(min(limit, 200))
    )
    if agent_id is not None:
        stmt = stmt.where(CallLog.agent_id == agent_id)
    rows = (await db.execute(stmt)).scalars().all()
    return list(rows)


@router.get("/active")
async def list_active_calls() -> list[dict]:
    """List active LiveKit rooms and their connected participants (SIP/Agent/WebRTC)."""
    try:
        async with get_livekit_api() as lk:
            rooms_resp = await lk.room.list_rooms(api.ListRoomsRequest())
            results: list[dict] = []
            for room in rooms_resp.rooms:
                parts_resp = await lk.room.list_participants(
                    api.ListParticipantsRequest(room=room.name)
                )
                participants = []
                for p in parts_resp.participants:
                    p_dict = MessageToDict(p, preserving_proto_field_name=True)
                    attrs = p_dict.get("attributes", {})
                    participants.append(
                        {
                            "sid": p_dict.get("sid"),
                            "identity": p_dict.get("identity"),
                            "name": p_dict.get("name"),
                            "kind": p_dict.get("kind", "STANDARD"),
                            "caller_number": attrs.get("sip.phoneNumber", ""),
                            "called_number": attrs.get("sip.trunkPhoneNumber", ""),
                        }
                    )
                results.append(
                    {
                        "sid": room.sid,
                        "name": room.name,
                        "num_participants": room.num_participants,
                        "creation_time": room.creation_time,
                        "participants": participants,
                    }
                )
            return results
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.delete("/active/{room_name}", status_code=status.HTTP_204_NO_CONTENT)
async def hangup_active_call(room_name: str) -> None:
    """Close an active LiveKit room and disconnect all participants."""
    try:
        async with get_livekit_api() as lk:
            await lk.room.delete_room(api.DeleteRoomRequest(room=room_name))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
