import logging
import os
from typing import Any

import httpx
from livekit.agents import AgentSession, RunContext, function_tool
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
