from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class CallLogCreate(BaseModel):
    room_name: str = Field(..., min_length=1, max_length=255)
    agent_id: UUID | None = None
    caller_number: str = ""
    called_number: str = ""
    sip_trunk_id: str = ""
    started_at: datetime | None = None
    ended_at: datetime | None = None
    transcript: list[dict] = Field(default_factory=list)
    transfer_events: list[dict] = Field(default_factory=list)


class CallLogRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    room_name: str
    agent_id: UUID | None
    agent_name: str | None = None
    caller_number: str
    called_number: str
    sip_trunk_id: str
    started_at: datetime
    ended_at: datetime | None
    transcript: list[dict]
    transfer_events: list[dict] = Field(default_factory=list)
