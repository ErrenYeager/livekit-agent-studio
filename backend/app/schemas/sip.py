from typing import Any, Literal

from pydantic import BaseModel, Field


class InboundTrunkPayload(BaseModel):
    """Form or raw-JSON payload for creating/updating a SIP Inbound Trunk."""

    name: str = Field(default="", max_length=128)
    numbers: list[str] = Field(default_factory=list)
    allowed_numbers: list[str] = Field(default_factory=list)
    allowed_addresses: list[str] = Field(default_factory=list)
    auth_username: str = ""
    auth_password: str = ""
    krisp_enabled: bool = False
    headers_to_attributes: dict[str, str] = Field(default_factory=dict)
    metadata: str = ""
    raw_json: dict[str, Any] | None = None


class DispatchRulePayload(BaseModel):
    """Form or raw-JSON payload for creating/updating a SIP Dispatch Rule."""

    name: str = Field(default="", max_length=128)
    trunk_ids: list[str] = Field(default_factory=list)
    rule_type: Literal["individual", "callee", "direct"] = "individual"
    room_prefix: str = "call-"
    room_name: str = ""
    pin: str = ""
    no_randomness: bool = False
    randomize: bool = False
    hide_phone_number: bool = False
    inbound_numbers: list[str] = Field(default_factory=list)

    # Agent dispatch binding
    agent_id: str | None = None
    agent_name: str = "studio-telephony-agent"
    agent_metadata: str = ""

    raw_json: dict[str, Any] | None = None
