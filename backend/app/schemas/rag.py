from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class KnowledgeDocumentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    agent_ids: list[UUID] = Field(default_factory=list)
    filename: str
    mime_type: str
    file_size: int
    status: str
    chunk_count: int
    error_message: str | None
    created_at: datetime


class DocumentAssignmentsUpdate(BaseModel):
    agent_ids: list[UUID] = Field(default_factory=list)


class RagQueryRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=1000)
    top_k: int = Field(default=4, ge=1, le=20)


class RagChunkResult(BaseModel):
    document_id: str
    filename: str
    chunk_index: int
    content: str
    score: float
