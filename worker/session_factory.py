from datetime import datetime, timezone
import logging
import os
from typing import Any

from google.protobuf.duration_pb2 import Duration
import httpx
from livekit import api, rtc
from livekit.agents import Agent, AgentSession, RunContext, function_tool, get_job_context
from livekit.plugins import (
    anthropic,
    assemblyai,
    cartesia,
    deepgram,
    elevenlabs,
    google,
    groq,
    openai,
    silero,
)

logger = logging.getLogger(__name__)


def _provider_cred(providers: dict[str, Any], name: str, env_var: str) -> tuple[str | None, str | None]:
    """Return (api_key, base_url) from DB provider overrides or environment variables."""
    override = providers.get(name, {})
    api_key = override.get("api_key") or os.getenv(env_var) or None
    base_url = override.get("base_url") or None
    return api_key, base_url


def build_stt(agent: dict[str, Any], providers: dict[str, Any]) -> Any:
    provider = agent.get("stt_provider", "deepgram")
    model = agent.get("stt_model", "nova-3")
    language = agent.get("stt_language", "en")

    if provider == "deepgram":
        api_key, _ = _provider_cred(providers, "deepgram", "DEEPGRAM_API_KEY")
        return deepgram.STT(model=model, language=language, api_key=api_key)

    if provider == "openai":
        api_key, base_url = _provider_cred(providers, "openai", "OPENAI_API_KEY")
        kwargs: dict[str, Any] = {"model": model, "language": language}
        if api_key:
            kwargs["api_key"] = api_key
        if base_url:
            kwargs["base_url"] = base_url
        return openai.STT(**kwargs)

    if provider == "google":
        api_key, _ = _provider_cred(providers, "google", "GOOGLE_API_KEY")
        kwargs = {"model": model, "languages": [language]}
        if api_key:
            kwargs["api_key"] = api_key
        return google.STT(**kwargs)

    if provider == "assemblyai":
        api_key, _ = _provider_cred(providers, "assemblyai", "ASSEMBLYAI_API_KEY")
        return assemblyai.STT(api_key=api_key)

    if provider == "custom_openai":
        api_key, base_url = _provider_cred(providers, "custom_openai", "CUSTOM_OPENAI_API_KEY")
        return openai.STT(
            model=model,
            language=language,
            api_key=api_key or "local-key",
            base_url=base_url or "http://127.0.0.1:8001/v1",
        )

    raise ValueError(f"Unsupported STT provider: {provider}")


def build_llm(agent: dict[str, Any], providers: dict[str, Any]) -> Any:
    provider = agent.get("llm_provider", "openai")
    model = agent.get("llm_model", "gpt-4o-mini")
    temperature = float(agent.get("temperature", 0.7))

    if provider == "openai":
        api_key, base_url = _provider_cred(providers, "openai", "OPENAI_API_KEY")
        kwargs: dict[str, Any] = {"model": model, "temperature": temperature}
        if api_key:
            kwargs["api_key"] = api_key
        if base_url:
            kwargs["base_url"] = base_url
        return openai.LLM(**kwargs)

    if provider == "openrouter":
        api_key, _ = _provider_cred(providers, "openrouter", "OPENROUTER_API_KEY")
        return openai.LLM.with_openrouter(
            model=model,
            api_key=api_key,
            temperature=temperature,
        )

    if provider == "google":
        api_key, _ = _provider_cred(providers, "google", "GOOGLE_API_KEY")
        kwargs = {"model": model, "temperature": temperature}
        if api_key:
            kwargs["api_key"] = api_key
        return google.LLM(**kwargs)

    if provider == "anthropic":
        api_key, _ = _provider_cred(providers, "anthropic", "ANTHROPIC_API_KEY")
        kwargs = {"model": model, "temperature": temperature}
        if api_key:
            kwargs["api_key"] = api_key
        return anthropic.LLM(**kwargs)

    if provider == "groq":
        api_key, _ = _provider_cred(providers, "groq", "GROQ_API_KEY")
        kwargs = {"model": model, "temperature": temperature}
        if api_key:
            kwargs["api_key"] = api_key
        return groq.LLM(**kwargs)

    if provider == "custom_openai":
        api_key, base_url = _provider_cred(providers, "custom_openai", "CUSTOM_OPENAI_API_KEY")
        return openai.LLM(
            model=model,
            temperature=temperature,
            api_key=api_key or "local-key",
            base_url=base_url or "http://127.0.0.1:11434/v1",
        )

    raise ValueError(f"Unsupported LLM provider: {provider}")


def build_tts(agent: dict[str, Any], providers: dict[str, Any]) -> Any:
    provider = agent.get("tts_provider", "cartesia")
    model = agent.get("tts_model", "sonic-2")
    voice = agent.get("tts_voice") or None

    if provider == "cartesia":
        api_key, _ = _provider_cred(providers, "cartesia", "CARTESIA_API_KEY")
        kwargs: dict[str, Any] = {"model": model}
        if voice:
            kwargs["voice"] = voice
        if api_key:
            kwargs["api_key"] = api_key
        return cartesia.TTS(**kwargs)

    if provider == "openai":
        api_key, base_url = _provider_cred(providers, "openai", "OPENAI_API_KEY")
        kwargs = {"model": model, "voice": voice or "alloy"}
        if api_key:
            kwargs["api_key"] = api_key
        if base_url:
            kwargs["base_url"] = base_url
        return openai.TTS(**kwargs)

    if provider == "elevenlabs":
        api_key, _ = _provider_cred(providers, "elevenlabs", "ELEVENLABS_API_KEY")
        kwargs = {"model": model}
        if voice:
            kwargs["voice_id"] = voice
        if api_key:
            kwargs["api_key"] = api_key
        return elevenlabs.TTS(**kwargs)

    if provider == "custom_openai":
        api_key, base_url = _provider_cred(providers, "custom_openai", "CUSTOM_OPENAI_API_KEY")
        return openai.TTS(
            model=model,
            voice=voice or "af_heart",
            api_key=api_key or "local-key",
            base_url=base_url or "http://127.0.0.1:8880/v1",
        )

    raise ValueError(f"Unsupported TTS provider: {provider}")


def build_sts(agent: dict[str, Any], providers: dict[str, Any]) -> Any:
    provider = agent.get("sts_provider", "openai")
    model = agent.get("sts_model", "gpt-4o-realtime-preview")
    voice = agent.get("sts_voice") or "alloy"
    temperature = float(agent.get("temperature", 0.7))

    if provider == "openai":
        api_key, base_url = _provider_cred(providers, "openai", "OPENAI_API_KEY")
        kwargs: dict[str, Any] = {
            "model": model,
            "voice": voice,
            "temperature": temperature,
        }
        if api_key:
            kwargs["api_key"] = api_key
        if base_url:
            kwargs["base_url"] = base_url
        return openai.realtime.RealtimeModel(**kwargs)

    if provider == "google":
        api_key, _ = _provider_cred(providers, "google", "GOOGLE_API_KEY")
        kwargs = {
            "model": model,
            "voice": voice or "Puck",
            "temperature": temperature,
        }
        if api_key:
            kwargs["api_key"] = api_key
        return google.realtime.RealtimeModel(**kwargs)

    raise ValueError(f"Unsupported STS provider: {provider}")


def build_rag_tool(agent_id: str, top_k: int, backend_url: str):
    """Create a function_tool scoped to the given agent's RAG knowledge base."""

    @function_tool
    async def search_knowledge_base(context: RunContext, query: str) -> str:
        """Search the agent's uploaded knowledge base documents for factual answers."""
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(
                    f"{backend_url}/api/agents/{agent_id}/rag/query",
                    json={"query": query, "top_k": top_k},
                )
                resp.raise_for_status()
                chunks = resp.json()
        except Exception as exc:
            logger.warning("RAG lookup failed for agent %s: %s", agent_id, exc)
            return "Knowledge base search is temporarily unavailable."

        if not chunks:
            return "No relevant information found in the knowledge base."

        formatted = []
        for idx, item in enumerate(chunks, start=1):
            formatted.append(
                f"[{idx}] ({item.get('filename', 'doc')}, score={item.get('score', 0)}): "
                f"{item.get('content', '')}"
            )
        return "\n\n".join(formatted)

    return search_knowledge_base


def _format_sip_destination(dest_type: str, destination: str) -> str:
    dest = destination.strip()
    if dest_type == "phone":
        if dest.lower().startswith(("tel:", "sip:", "sips:")):
            return dest
        return f"tel:{dest}"
    if dest_type == "sip":
        if dest.lower().startswith(("sip:", "sips:")):
            return dest
        return f"sip:{dest}"
    return dest


def build_transfer_instructions(transfer_rules: list[dict[str, Any]]) -> str:
    """Build runtime prompt instructions describing configured conditional call transfer rules."""
    active_rules = [r for r in transfer_rules if r.get("enabled", True) and r.get("id")]
    if not active_rules:
        return ""

    lines = [
        "",
        "## Call Transfer Rules",
        "You have access to the `transfer_call` tool to transfer the caller when a configured situation applies.",
        "Only transfer when the conversation clearly matches one of the rules below, and always pass the exact `rule_id`:",
    ]
    for rule in active_rules:
        confirm_note = (
            "confirm or inform the caller first"
            if rule.get("confirm_before_transfer", True)
            else "transfer immediately once matched"
        )
        lines.append(
            f"- rule_id=\"{rule['id']}\" | target=\"{rule.get('name', 'Destination')}\" "
            f"| type={rule.get('destination_type', 'phone')} | {confirm_note}: "
            f"Transfer when: {rule.get('situation', '').strip()}"
        )
    return "\n".join(lines)


def build_transfer_tool(
    agent_cfg: dict[str, Any],
    backend_url: str,
    sip_info: dict[str, str],
    transfer_events: list[dict[str, Any]],
    depth: int = 0,
):
    """Create a function_tool that transfers calls to a configured phone/SIP/agent destination."""
    enabled_rules = {
        str(r["id"]): r
        for r in agent_cfg.get("transfer_rules", [])
        if r.get("enabled", True) and r.get("id")
    }
    agent_id = str(agent_cfg.get("id", ""))
    pipeline_mode = agent_cfg.get("pipeline_mode", "pipeline")

    @function_tool
    async def transfer_call(context: RunContext, rule_id: str, reason: str = "") -> Any:
        """Transfer the active call according to one of the configured transfer rules."""
        rule = enabled_rules.get(rule_id)
        if rule is None:
            return (
                f"Invalid or disabled transfer rule_id '{rule_id}'. "
                f"Valid rule_ids: {', '.join(enabled_rules.keys()) or 'none'}."
            )

        dest_type = str(rule.get("destination_type", "phone"))
        dest = str(rule.get("destination", "")).strip()
        rule_name = str(rule.get("name", rule_id))
        pre_msg = str(rule.get("pre_transfer_message", "") or "").strip()

        def _record(status: str, detail: str = "") -> None:
            transfer_events.append(
                {
                    "rule_id": rule_id,
                    "rule_name": rule_name,
                    "destination_type": dest_type,
                    "destination": dest,
                    "reason": reason,
                    "status": status,
                    "detail": detail,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                }
            )

        if dest_type == "agent":
            if depth >= 3:
                _record("failed", "Max agent handoff depth (3) reached")
                return "Maximum internal agent transfer depth reached. Please assist the caller directly."

            try:
                async with httpx.AsyncClient(timeout=10.0) as client:
                    resp = await client.get(f"{backend_url}/api/agents/{dest}/runtime")
                    resp.raise_for_status()
                    runtime = resp.json()
            except Exception as exc:
                logger.warning("Failed to fetch target agent %s for handoff: %s", dest, exc)
                _record("failed", f"Could not load target agent config: {exc}")
                return "Could not transfer to the target agent right now. Please apologize and continue helping."

            target_cfg: dict[str, Any] = runtime["agent"]
            target_providers: dict[str, Any] = runtime.get("providers", {})
            target_agent = build_configured_agent(
                agent_cfg=target_cfg,
                providers=target_providers,
                backend_url=backend_url,
                sip_info=sip_info,
                transfer_events=transfer_events,
                depth=depth + 1,
                source_pipeline_mode=pipeline_mode,
            )
            _record("handoff", f"Transferred to agent {target_cfg.get('name', dest)}")
            handoff_note = (
                pre_msg
                or f"You have been connected via transfer ({rule_name}). Reason: {reason or 'caller request'}. Greet the caller briefly and assist them."
            )
            return target_agent, handoff_note

        # Cold SIP transfer ("phone" or "sip")
        job_ctx = get_job_context()
        sip_participant = next(
            (
                p
                for p in job_ctx.room.remote_participants.values()
                if p.kind == rtc.ParticipantKind.PARTICIPANT_KIND_SIP
            ),
            None,
        )
        transfer_to = _format_sip_destination(dest_type, dest)

        if pre_msg:
            if pipeline_mode == "sts":
                await context.session.generate_reply(
                    instructions=f"Say this to the caller before transferring: {pre_msg}"
                )
            else:
                await context.session.say(pre_msg, allow_interruptions=False)
        else:
            await context.wait_for_playout()

        if sip_participant is None:
            _record("simulated", "No SIP participant in room (WebRTC browser test)")
            return (
                f"Browser test mode: simulated transfer to '{rule_name}' ({transfer_to}). "
                f"On a live SIP call, the caller would now be transferred."
            )

        timeout_sec = max(5, min(120, int(rule.get("ringing_timeout_sec") or 30)))
        play_dialtone = bool(rule.get("play_dialtone", False))

        try:
            await job_ctx.api.sip.transfer_sip_participant(
                api.TransferSIPParticipantRequest(
                    room_name=job_ctx.room.name,
                    participant_identity=sip_participant.identity,
                    transfer_to=transfer_to,
                    play_dialtone=play_dialtone,
                    ringing_timeout=Duration(seconds=timeout_sec),
                )
            )
            _record("transferred")
            return f"Call successfully transferred to {rule_name}."
        except api.SipCallError as exc:
            detail = " ".join(
                part
                for part in [
                    f"reason={exc.sip_transfer_reason}" if exc.sip_transfer_reason else "",
                    f"sip={exc.sip_status_code} {exc.sip_status}".strip()
                    if exc.sip_status_code is not None
                    else "",
                ]
                if part
            ) or str(exc)
            logger.warning("SIP transfer failed for agent %s (%s): %s", agent_id, transfer_to, detail)
            _record("failed", detail)
            return (
                "The call transfer could not be completed because the destination rejected it or did not answer. "
                "Inform the caller and continue assisting them."
            )
        except Exception as exc:
            logger.warning("SIP transfer error for agent %s (%s): %s", agent_id, transfer_to, exc)
            _record("failed", str(exc))
            return (
                "The call transfer failed due to a technical issue. "
                "Apologize briefly and continue assisting the caller."
            )

    return transfer_call


def build_configured_agent(
    agent_cfg: dict[str, Any],
    providers: dict[str, Any],
    backend_url: str,
    sip_info: dict[str, str],
    transfer_events: list[dict[str, Any]],
    depth: int = 0,
    source_pipeline_mode: str | None = None,
) -> Agent:
    """Build a LiveKit Agent with prompt, RAG tool, and conditional transfer tool."""
    instructions = agent_cfg.get("system_prompt") or "You are a helpful voice assistant."
    if sip_info.get("caller_number"):
        instructions = instructions.replace("{{caller_number}}", sip_info["caller_number"])

    tools: list[Any] = []
    agent_id = str(agent_cfg.get("id", ""))
    if agent_cfg.get("rag_enabled") and agent_id:
        top_k = int(agent_cfg.get("rag_top_k", 4))
        tools.append(build_rag_tool(agent_id, top_k, backend_url))

    transfer_rules = agent_cfg.get("transfer_rules") or []
    if agent_cfg.get("transfer_enabled") and any(r.get("enabled", True) for r in transfer_rules):
        transfer_block = build_transfer_instructions(transfer_rules)
        if transfer_block:
            instructions = f"{instructions}\n{transfer_block}"
            tools.append(
                build_transfer_tool(
                    agent_cfg=agent_cfg,
                    backend_url=backend_url,
                    sip_info=sip_info,
                    transfer_events=transfer_events,
                    depth=depth,
                )
            )

    kwargs: dict[str, Any] = {
        "instructions": instructions,
        "tools": tools,
    }
    if (
        source_pipeline_mode == "pipeline"
        and agent_cfg.get("pipeline_mode", "pipeline") == "pipeline"
    ):
        kwargs["llm"] = build_llm(agent_cfg, providers)
        kwargs["tts"] = build_tts(agent_cfg, providers)
        kwargs["allow_interruptions"] = bool(agent_cfg.get("allow_interruptions", True))

    return Agent(**kwargs)


def build_agent_session(
    agent: dict[str, Any],
    providers: dict[str, Any],
    vad: silero.VAD,
) -> AgentSession:
    """Construct an AgentSession in either Cascaded Pipeline or STS Realtime mode."""
    mode = agent.get("pipeline_mode", "pipeline")
    allow_interruptions = bool(agent.get("allow_interruptions", True))

    if mode == "sts":
        realtime_llm = build_sts(agent, providers)
        return AgentSession(
            llm=realtime_llm,
            vad=vad,
            allow_interruptions=allow_interruptions,
        )

    return AgentSession(
        stt=build_stt(agent, providers),
        llm=build_llm(agent, providers),
        tts=build_tts(agent, providers),
        vad=vad,
        allow_interruptions=allow_interruptions,
    )
