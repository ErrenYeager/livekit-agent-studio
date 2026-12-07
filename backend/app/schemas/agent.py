import re
from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


PipelineMode = Literal["pipeline", "sts"]
TransferDestinationType = Literal["phone", "sip", "agent"]

_PHONE_CLEAN_RE = re.compile(r"[\s().-]+")
_PHONE_VALID_RE = re.compile(r"^\+?[0-9*#]{2,20}$")
_SIP_URI_RE = re.compile(r"^sips?:[^@\s]+@[^@\s]+$", re.IGNORECASE)


class TransferRule(BaseModel):
    """Conditional call transfer rule configured on a telephony agent."""

    id: str = Field(..., min_length=1, max_length=64)
    name: str = Field(..., min_length=1, max_length=100)
    situation: str = Field(..., min_length=1, max_length=600)
    destination_type: TransferDestinationType
    destination: str = Field(..., min_length=1, max_length=255)
    pre_transfer_message: str = Field(default="", max_length=500)
    confirm_before_transfer: bool = True
    play_dialtone: bool = False
    ringing_timeout_sec: int = Field(default=30, ge=5, le=120)
    enabled: bool = True

    @model_validator(mode="after")
    def validate_and_normalize(self) -> "TransferRule":
        self.id = self.id.strip()
        self.name = self.name.strip()
        self.situation = self.situation.strip()
        self.pre_transfer_message = self.pre_transfer_message.strip()
        dest = self.destination.strip()

        if not self.id or not self.name or not self.situation or not dest:
            raise ValueError("Transfer rule id, name, situation, and destination are required.")

        if self.destination_type == "phone":
            if dest.lower().startswith("tel:"):
                dest = dest[4:]
            dest = _PHONE_CLEAN_RE.sub("", dest)
            if not _PHONE_VALID_RE.match(dest):
                raise ValueError(
                    "Phone destination must be a valid number or extension (2-20 digits, optional leading +)."
                )
            self.destination = dest
        elif self.destination_type == "sip":
            if any(ch.isspace() for ch in dest):
                raise ValueError("SIP destination must not contain whitespace.")
            if not dest.lower().startswith(("sip:", "sips:")):
                dest = f"sip:{dest}"
            if not _SIP_URI_RE.match(dest):
                raise ValueError("SIP destination must be formatted as sip:user@host.")
            self.destination = dest
        elif self.destination_type == "agent":
            try:
                self.destination = str(UUID(dest))
            except ValueError as exc:
                raise ValueError("Agent destination must be a valid agent UUID.") from exc

        return self


def _ensure_unique_rule_ids(rules: list[TransferRule]) -> list[TransferRule]:
    seen: set[str] = set()
    for rule in rules:
        if rule.id in seen:
            raise ValueError(f"Duplicate transfer rule id: {rule.id}")
        seen.add(rule.id)
    return rules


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

    transfer_enabled: bool = False
    transfer_rules: list[TransferRule] = Field(default_factory=list)

    @field_validator("transfer_rules")
    @classmethod
    def check_unique_rule_ids(cls, v: list[TransferRule]) -> list[TransferRule]:
        return _ensure_unique_rule_ids(v)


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
    transfer_enabled: bool | None = None
    transfer_rules: list[TransferRule] | None = None

    @field_validator("transfer_rules")
    @classmethod
    def check_unique_rule_ids(cls, v: list[TransferRule] | None) -> list[TransferRule] | None:
        if v is not None:
            return _ensure_unique_rule_ids(v)
        return v


class AgentRead(AgentBase):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    document_ids: list[UUID] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime
