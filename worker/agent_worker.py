from datetime import datetime, timezone
import json
import logging
from typing import Any

import httpx
from livekit import rtc
from livekit.agents import Agent, AgentServer, JobContext, JobProcess, cli
from livekit.plugins import silero

from config import get_backend_url
from session_factory import build_agent_session, build_rag_tool

logger = logging.getLogger("telephony-studio-worker")

server = AgentServer()


def prewarm(proc: JobProcess) -> None:
    """Load Silero VAD once per worker process."""
    proc.userdata["vad"] = silero.VAD.load()


server.setup_fnc = prewarm


def _parse_job_metadata(raw: str | None) -> dict[str, Any]:
    if not raw:
        return {}
    try:
        parsed = json.loads(raw)
        return parsed if isinstance(parsed, dict) else {}
    except json.JSONDecodeError:
        return {}


async def _fetch_runtime_config(backend_url: str, agent_id: str) -> dict[str, Any]:
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.get(f"{backend_url}/api/agents/{agent_id}/runtime")
        resp.raise_for_status()
        return resp.json()


def _extract_sip_info(room: rtc.Room) -> dict[str, str]:
    for participant in room.remote_participants.values():
        if participant.kind == rtc.ParticipantKind.PARTICIPANT_KIND_SIP:
            attrs = participant.attributes or {}
            return {
                "caller_number": attrs.get("sip.phoneNumber", ""),
                "called_number": attrs.get("sip.trunkPhoneNumber", ""),
                "sip_trunk_id": attrs.get("sip.trunkID", ""),
            }
    return {"caller_number": "", "called_number": "", "sip_trunk_id": ""}


def _extract_transcript(session: Any) -> list[dict[str, str]]:
    items: list[dict[str, str]] = []
    history = getattr(session, "history", None)
    if not history or not hasattr(history, "items"):
        return items
    for item in history.items:
        role = getattr(item, "role", None)
        text_content = getattr(item, "text_content", None)
        if role and text_content:
            items.append({"role": str(role), "text": str(text_content)})
    return items


@server.rtc_session(agent_name="studio-telephony-agent")
async def entrypoint(ctx: JobContext) -> None:
    """Handle an incoming SIP or WebRTC room job dynamically from agent_id metadata."""
    started_at = datetime.now(timezone.utc)
    backend_url = get_backend_url()
    meta = _parse_job_metadata(ctx.job.metadata)
    agent_id = meta.get("agent_id")

    if not agent_id:
        logger.error("No agent_id in job metadata (%r); cannot start session.", ctx.job.metadata)
        return

    runtime = await _fetch_runtime_config(backend_url, str(agent_id))
    agent_cfg: dict[str, Any] = runtime["agent"]
    providers: dict[str, Any] = runtime.get("providers", {})

    await ctx.connect()
    sip_info = _extract_sip_info(ctx.room)

    instructions = agent_cfg.get("system_prompt") or "You are a helpful voice assistant."
    if sip_info["caller_number"]:
        instructions = instructions.replace("{{caller_number}}", sip_info["caller_number"])

    tools = []
    if agent_cfg.get("rag_enabled"):
        top_k = int(agent_cfg.get("rag_top_k", 4))
        tools.append(build_rag_tool(str(agent_id), top_k, backend_url))

    vad: silero.VAD = ctx.proc.userdata.get("vad") or silero.VAD.load()
    session = build_agent_session(agent_cfg, providers, vad)

    async def _save_call_log() -> None:
        ended_at = datetime.now(timezone.utc)
        payload = {
            "room_name": ctx.room.name,
            "agent_id": str(agent_id),
            "caller_number": sip_info["caller_number"],
            "called_number": sip_info["called_number"],
            "sip_trunk_id": sip_info["sip_trunk_id"],
            "started_at": started_at.isoformat(),
            "ended_at": ended_at.isoformat(),
            "transcript": _extract_transcript(session),
        }
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                await client.post(f"{backend_url}/api/calls/log", json=payload)
        except Exception as exc:
            logger.warning("Failed to save call log for room %s: %s", ctx.room.name, exc)

    ctx.add_shutdown_callback(_save_call_log)

    await session.start(
        room=ctx.room,
        agent=Agent(instructions=instructions, tools=tools),
    )

    if agent_cfg.get("greeting_enabled", True):
        greeting = (agent_cfg.get("welcome_greeting") or "").strip()
        if greeting:
            if agent_cfg.get("pipeline_mode") == "sts":
                await session.generate_reply(
                    instructions=f"Greet the caller now by saying: {greeting}"
                )
            else:
                await session.say(greeting, allow_interruptions=True)


if __name__ == "__main__":
    cli.run_app(server)
