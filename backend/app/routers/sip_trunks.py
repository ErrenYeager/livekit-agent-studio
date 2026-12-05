from fastapi import APIRouter, HTTPException, status
from google.protobuf.json_format import MessageToDict, ParseDict
from livekit import api

from app.schemas.sip import InboundTrunkPayload
from app.services.livekit_client import get_livekit_api

router = APIRouter(prefix="/api/sip/inbound-trunks", tags=["sip-trunks"])


def _trunk_to_dict(trunk: api.SIPInboundTrunkInfo) -> dict:
    data = MessageToDict(trunk, preserving_proto_field_name=True)
    # Never echo auth_password in plaintext if present
    if data.get("auth_password"):
        data["has_auth_password"] = True
        data["auth_password"] = "••••••••"
    else:
        data["has_auth_password"] = False
    return data


def _build_trunk_info(payload: InboundTrunkPayload) -> api.SIPInboundTrunkInfo:
    if payload.raw_json is not None:
        raw = payload.raw_json.get("trunk", payload.raw_json)
        return ParseDict(raw, api.SIPInboundTrunkInfo(), ignore_unknown_fields=True)

    return api.SIPInboundTrunkInfo(
        name=payload.name,
        numbers=[n.strip() for n in payload.numbers if n.strip()],
        allowed_numbers=[n.strip() for n in payload.allowed_numbers if n.strip()],
        allowed_addresses=[a.strip() for a in payload.allowed_addresses if a.strip()],
        auth_username=payload.auth_username,
        auth_password=payload.auth_password,
        krisp_enabled=payload.krisp_enabled,
        headers_to_attributes=payload.headers_to_attributes,
        metadata=payload.metadata,
    )


@router.get("")
async def list_inbound_trunks() -> list[dict]:
    """List all SIP inbound trunks configured on LiveKit SIP."""
    try:
        async with get_livekit_api() as lk:
            resp = await lk.sip.list_sip_inbound_trunk(api.ListSIPInboundTrunkRequest())
            return [_trunk_to_dict(t) for t in resp.items]
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_inbound_trunk(payload: InboundTrunkPayload) -> dict:
    """Create a new SIP inbound trunk."""
    try:
        trunk_info = _build_trunk_info(payload)
        async with get_livekit_api() as lk:
            created = await lk.sip.create_sip_inbound_trunk(
                api.CreateSIPInboundTrunkRequest(trunk=trunk_info)
            )
            return _trunk_to_dict(created)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.put("/{trunk_id}")
async def update_inbound_trunk(trunk_id: str, payload: InboundTrunkPayload) -> dict:
    """Replace/update an existing SIP inbound trunk."""
    try:
        trunk_info = _build_trunk_info(payload)
        trunk_info.sip_trunk_id = trunk_id
        async with get_livekit_api() as lk:
            updated = await lk.sip.update_sip_inbound_trunk(trunk_id, trunk_info)
            return _trunk_to_dict(updated)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.delete("/{trunk_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_inbound_trunk(trunk_id: str) -> None:
    """Delete a SIP inbound trunk by ID."""
    try:
        async with get_livekit_api() as lk:
            await lk.sip.delete_sip_trunk(api.DeleteSIPTrunkRequest(sip_trunk_id=trunk_id))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
