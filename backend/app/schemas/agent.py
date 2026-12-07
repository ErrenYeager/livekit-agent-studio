from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


PipelineMode = Literal["pipeline", "sts"]


class AgentBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    description: str = Field(default="", max_length=500)
    system_prompt: str = Field(default="You are a helpful voice assistant.")
    welcome_greeting: str = Field(default="Hello! How can I help you today?")
    greeting_enabled: bool = True

    pipeline_mode: PipelineMode = "pipeline"

    # Cascaded Pipeline
    stt_provider: str = "deepgram"
    stt_model: str = "nova-3"
    stt_language: str = "en"

    llm_provider: str = "openai"
    llm_model: str = "gpt-4o-mini"
    temperature: float = Field(default=0.7, ge=0.0, le=2.0)

    tts_provider: str = "cartesia"
    tts_model: str = "sonic-2"
    tts_voice: str = ""

    # Speech-to-Speech (Realtime)
    sts_provider: str = "openai"
    sts_model: str = "gpt-4o-realtime-preview"
    sts_voice: str = "alloy"

    # Telephony & RAG
    allow_interruptions: bool = True
    noise_cancellation: bool = False
    max_call_duration_sec: int = Field(default=1800, ge=30, le=14400)
    rag_enabled: bool = False
    rag_top_k: int = Field(default=4, ge=1, le=20)


class AgentCreate(AgentBase):
    document_ids: list[UUID] = Field(default_factory=list)


class AgentUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=500)
    system_prompt: str | None = None
    welcome_greeting: str | None = None
    greeting_enabled: bool | None = None
    pipeline_mode: PipelineMode | None = None

    stt_provider: str | None = None
    stt_model: str | None = None
    stt_language: str | None = None

    llm_provider: str | None = None
    llm_model: str | None = None
    temperature: float | None = Field(default=None, ge=0.0, le=2.0)

    tts_provider: str | None = None
    tts_model: str | None = None
    tts_voice: str | None = None

    sts_provider: str | None = None
    sts_model: str | None = None
    sts_voice: str | None = None

    allow_interruptions: bool | None = None
    noise_cancellation: bool | None = None
    max_call_duration_sec: int | None = Field(default=None, ge=30, le=14400)
    rag_enabled: bool | None = None
    rag_top_k: int | None = Field(default=None, ge=1, le=20)
    document_ids: list[UUID] | None = None


class AgentRead(AgentBase):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    document_ids: list[UUID] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime
