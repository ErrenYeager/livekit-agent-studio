from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class ProviderUpsert(BaseModel):
    display_name: str = Field(..., min_length=1, max_length=128)
    base_url: str = Field(default="", max_length=512)
    api_key: str | None = Field(
        default=None,
        description="Optional override API key. Omit or pass None to keep existing key.",
    )
    is_enabled: bool = True
    extra_config: dict = Field(default_factory=dict)


class ProviderRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    provider: str
    display_name: str
    base_url: str
    has_api_key: bool
    is_enabled: bool
    extra_config: dict
    updated_at: datetime
