import uuid
from datetime import datetime, timezone

from pgvector.sqlalchemy import Vector
from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Table, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.config import get_settings
from app.db.session import Base

EMBEDDING_DIM = get_settings().embedding_dim


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Agent(Base):
    """Configured telephony voice agent (Pipeline or STS)."""

    __tablename__ = "agents"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str] = mapped_column(String(500), default="", nullable=False)

    system_prompt: Mapped[str] = mapped_column(
        Text,
        default="You are a helpful voice assistant.",
        nullable=False,
    )
    welcome_greeting: Mapped[str] = mapped_column(
        Text,
        default="Hello! How can I help you today?",
        nullable=False,
    )
    greeting_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    # "pipeline" (STT -> LLM -> TTS) or "sts" (Speech-to-Speech Realtime)
    pipeline_mode: Mapped[str] = mapped_column(String(20), default="pipeline", nullable=False)

    # Cascaded Pipeline config
    stt_provider: Mapped[str] = mapped_column(String(64), default="deepgram", nullable=False)
    stt_model: Mapped[str] = mapped_column(String(128), default="nova-3", nullable=False)
    stt_language: Mapped[str] = mapped_column(String(16), default="en", nullable=False)

    llm_provider: Mapped[str] = mapped_column(String(64), default="openai", nullable=False)
    llm_model: Mapped[str] = mapped_column(String(128), default="gpt-4o-mini", nullable=False)
    temperature: Mapped[float] = mapped_column(Float, default=0.7, nullable=False)

    tts_provider: Mapped[str] = mapped_column(String(64), default="cartesia", nullable=False)
    tts_model: Mapped[str] = mapped_column(String(128), default="sonic-2", nullable=False)
    tts_voice: Mapped[str] = mapped_column(String(128), default="", nullable=False)

    # Speech-to-Speech (STS / Realtime) config
    sts_provider: Mapped[str] = mapped_column(String(64), default="openai", nullable=False)
    sts_model: Mapped[str] = mapped_column(String(128), default="gpt-4o-realtime-preview", nullable=False)
    sts_voice: Mapped[str] = mapped_column(String(128), default="alloy", nullable=False)

    # Telephony & RAG options
    allow_interruptions: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    noise_cancellation: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    max_call_duration_sec: Mapped[int] = mapped_column(Integer, default=1800, nullable=False)
    rag_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    rag_top_k: Mapped[int] = mapped_column(Integer, default=4, nullable=False)

    # Conditional Call Transfer config
    transfer_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    transfer_rules: Mapped[list[dict]] = mapped_column(JSONB, default=list, nullable=False)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )

    documents: Mapped[list["KnowledgeDocument"]] = relationship(
        secondary="agent_documents", back_populates="agents"
    )

    @property
    def document_ids(self) -> list[uuid.UUID]:
        return [doc.id for doc in self.documents]


agent_documents = Table(
    "agent_documents",
    Base.metadata,
    Column(
        "agent_id",
        UUID(as_uuid=True),
        ForeignKey("agents.id", ondelete="CASCADE"),
        primary_key=True,
    ),
    Column(
        "document_id",
        UUID(as_uuid=True),
        ForeignKey("knowledge_documents.id", ondelete="CASCADE"),
        primary_key=True,
    ),
)


class KnowledgeDocument(Base):
    """Uploaded document in the RAG knowledge base, assignable to agents."""

    __tablename__ = "knowledge_documents"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    mime_type: Mapped[str] = mapped_column(String(128), default="application/octet-stream", nullable=False)
    file_size: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="pending", nullable=False)
    chunk_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    content: Mapped[str | None] = mapped_column(Text, nullable=True, deferred=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    agents: Mapped[list[Agent]] = relationship(
        secondary=agent_documents, back_populates="documents"
    )
    chunks: Mapped[list["DocumentChunk"]] = relationship(
        back_populates="document", cascade="all, delete-orphan"
    )

    @property
    def agent_ids(self) -> list[uuid.UUID]:
        return [agent.id for agent in self.agents]


class DocumentChunk(Base):
    """Embedded text chunk for pgvector similarity search."""

    __tablename__ = "document_chunks"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    document_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("knowledge_documents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    chunk_index: Mapped[int] = mapped_column(Integer, nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    embedding: Mapped[list[float]] = mapped_column(Vector(EMBEDDING_DIM), nullable=False)
    chunk_metadata: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)

    document: Mapped[KnowledgeDocument] = relationship(back_populates="chunks")


class CallLog(Base):
    """SIP / WebRTC test call session log and transcript."""

    __tablename__ = "call_logs"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    room_name: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    agent_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("agents.id", ondelete="SET NULL"), nullable=True, index=True
    )
    caller_number: Mapped[str] = mapped_column(String(64), default="", nullable=False)
    called_number: Mapped[str] = mapped_column(String(64), default="", nullable=False)
    sip_trunk_id: Mapped[str] = mapped_column(String(128), default="", nullable=False)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    transcript: Mapped[list[dict]] = mapped_column(JSONB, default=list, nullable=False)
    transfer_events: Mapped[list[dict]] = mapped_column(JSONB, default=list, nullable=False)

    agent: Mapped[Agent | None] = relationship("Agent")

    @property
    def agent_name(self) -> str | None:
        return self.agent.name if self.agent else None


class ProviderConfig(Base):
    """Optional UI-managed overrides for model provider endpoints and credentials."""

    __tablename__ = "provider_configs"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    provider: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    display_name: Mapped[str] = mapped_column(String(128), nullable=False)
    base_url: Mapped[str] = mapped_column(String(512), default="", nullable=False)
    api_key: Mapped[str] = mapped_column(Text, default="", nullable=False)
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    extra_config: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )
