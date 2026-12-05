import json

from fastapi import APIRouter, HTTPException, status
from google.protobuf.json_format import MessageToDict, ParseDict
from livekit import api

from app.schemas.sip import DispatchRulePayload
from app.services.livekit_client import get_livekit_api

router = APIRouter(prefix="/api/sip/dispatch-rules", tags=["sip-dispatch-rules"])


def _rule_to_dict(rule: api.SIPDispatchRuleInfo) -> dict:
    data = MessageToDict(rule, preserving_proto_field_name=True)
    # Extract agent_id from room_config.agents[0].metadata if JSON-formatted
    extracted_agent_id: str | None = None
    agents = data.get("room_config", {}).get("agents", [])
    if agents:
        raw_meta = agents[0].get("metadata", "")
        if raw_meta:
            try:
                parsed = json.loads(raw_meta)
                if isinstance(parsed, dict) and "agent_id" in parsed:
                    extracted_agent_id = str(parsed["agent_id"])
            except json.JSONDecodeError:
                pass
    data["extracted_agent_id"] = extracted_agent_id
    return data


def _build_rule_info(payload: DispatchRulePayload) -> api.SIPDispatchRuleInfo:
    if payload.raw_json is not None:
        raw = payload.raw_json.get("dispatch_rule", payload.raw_json)
        return ParseDict(raw, api.SIPDispatchRuleInfo(), ignore_unknown_fields=True)

    if payload.rule_type == "individual":
        sip_rule = api.SIPDispatchRule(
            dispatch_rule_individual=api.SIPDispatchRuleIndividual(
                room_prefix=payload.room_prefix,
                pin=payload.pin,
                no_randomness=payload.no_randomness,
            )
        )
    elif payload.rule_type == "callee":
        sip_rule = api.SIPDispatchRule(
            dispatch_rule_callee=api.SIPDispatchRuleCallee(
                room_prefix=payload.room_prefix,
                pin=payload.pin,
                randomize=payload.randomize,
            )
        )
    else:
        sip_rule = api.SIPDispatchRule(
            dispatch_rule_direct=api.SIPDispatchRuleDirect(
                room_name=payload.room_name or "default-room",
                pin=payload.pin,
            )
        )

    room_config = None
    if payload.agent_id or payload.agent_metadata or payload.agent_name:
        if payload.agent_id:
            meta_obj: dict = {"agent_id": payload.agent_id}
            if payload.agent_metadata:
                try:
                    extra = json.loads(payload.agent_metadata)
                    if isinstance(extra, dict):
                        meta_obj.update(extra)
                except json.JSONDecodeError:
                    meta_obj["custom"] = payload.agent_metadata
            metadata_str = json.dumps(meta_obj)
        else:
            metadata_str = payload.agent_metadata

        if payload.agent_id or payload.agent_metadata:
            room_config = api.RoomConfiguration(
                agents=[
                    api.RoomAgentDispatch(
                        agent_name=payload.agent_name or "studio-telephony-agent",
                        metadata=metadata_str,
                    )
                ]
            )

    kwargs: dict = {
        "rule": sip_rule,
        "name": payload.name,
        "trunk_ids": [t.strip() for t in payload.trunk_ids if t.strip()],
        "hide_phone_number": payload.hide_phone_number,
        "inbound_numbers": [n.strip() for n in payload.inbound_numbers if n.strip()],
    }
    if room_config is not None:
        kwargs["room_config"] = room_config

    return api.SIPDispatchRuleInfo(**kwargs)


@router.get("")
async def list_dispatch_rules() -> list[dict]:
    """List all SIP dispatch rules configured on LiveKit SIP."""
    try:
        async with get_livekit_api() as lk:
            resp = await lk.sip.list_sip_dispatch_rule(api.ListSIPDispatchRuleRequest())
            return [_rule_to_dict(r) for r in resp.items]
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_dispatch_rule(payload: DispatchRulePayload) -> dict:
    """Create a new SIP dispatch rule."""
    try:
        rule_info = _build_rule_info(payload)
        async with get_livekit_api() as lk:
            created = await lk.sip.create_sip_dispatch_rule(
                api.CreateSIPDispatchRuleRequest(dispatch_rule=rule_info)
            )
            return _rule_to_dict(created)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.put("/{rule_id}")
async def update_dispatch_rule(rule_id: str, payload: DispatchRulePayload) -> dict:
    """Replace/update an existing SIP dispatch rule."""
    try:
        rule_info = _build_rule_info(payload)
        rule_info.sip_dispatch_rule_id = rule_id
        async with get_livekit_api() as lk:
            updated = await lk.sip.update_sip_dispatch_rule(rule_id, rule_info)
            return _rule_to_dict(updated)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.delete("/{rule_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_dispatch_rule(rule_id: str) -> None:
    """Delete a SIP dispatch rule by ID."""
    try:
        async with get_livekit_api() as lk:
            await lk.sip.delete_sip_dispatch_rule(
                api.DeleteSIPDispatchRuleRequest(sip_dispatch_rule_id=rule_id)
            )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
