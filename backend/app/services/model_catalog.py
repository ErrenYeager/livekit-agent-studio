from app.config import get_settings

PROVIDER_ENV_MAP = {
    "openai": "openai_api_key",
    "openrouter": "openrouter_api_key",
    "google": "google_api_key",
    "deepgram": "deepgram_api_key",
    "anthropic": "anthropic_api_key",
    "cartesia": "cartesia_api_key",
    "elevenlabs": "elevenlabs_api_key",
    "groq": "groq_api_key",
    "custom_openai": None,
}


def _env_key_configured(provider: str) -> bool:
    attr = PROVIDER_ENV_MAP.get(provider)
    if attr is None:
        return True
    settings = get_settings()
    return bool(getattr(settings, attr, ""))


def get_model_catalog(db_configured_providers: set[str] | None = None) -> dict:
    """Return supported STT, LLM, TTS, and STS providers/models with configuration status."""
    db_set = db_configured_providers or set()

    def is_ready(provider: str) -> bool:
        return provider in db_set or _env_key_configured(provider)

    return {
        "stt": [
            {
                "provider": "deepgram",
                "label": "Deepgram",
                "configured": is_ready("deepgram"),
                "models": [
                    {"id": "nova-3", "label": "Nova-3 (General)"},
                    {"id": "nova-2-phonecall", "label": "Nova-2 Phonecall"},
                ],
            },
            {
                "provider": "openai",
                "label": "OpenAI STT",
                "configured": is_ready("openai"),
                "models": [
                    {"id": "gpt-4o-transcribe", "label": "GPT-4o Transcribe"},
                    {"id": "gpt-4o-mini-transcribe", "label": "GPT-4o Mini Transcribe"},
                    {"id": "whisper-1", "label": "Whisper-1"},
                ],
            },
            {
                "provider": "google",
                "label": "Google Gemini STT",
                "configured": is_ready("google"),
                "models": [
                    {"id": "gemini-2.5-flash", "label": "Gemini 2.5 Flash"},
                ],
            },
            {
                "provider": "openrouter",
                "label": "OpenRouter",
                "configured": is_ready("openrouter"),
                "models": [
                    {"id": "openai/gpt-4o-mini", "label": "OpenAI GPT-4o Mini (via OpenRouter)"},
                    {"id": "anthropic/claude-sonnet-4.5", "label": "Claude Sonnet 4.5 (via OpenRouter)"},
                    {"id": "google/gemini-2.5-flash", "label": "Gemini 2.5 Flash (via OpenRouter)"},
                ],
            },
            {
                "provider": "custom_openai",
                "label": "Local / OpenAI-Compatible (Faster-Whisper / Speaches)",
                "configured": True,
                "models": [
                    {"id": "Systran/faster-whisper-small", "label": "Faster-Whisper Small"},
                    {"id": "Systran/faster-whisper-large-v3", "label": "Faster-Whisper Large v3"},
                ],
            },
        ],
        "llm": [
            {
                "provider": "openai",
                "label": "OpenAI",
                "configured": is_ready("openai"),
                "models": [
                    {"id": "gpt-4o-mini", "label": "GPT-4o Mini"},
                    {"id": "gpt-4o", "label": "GPT-4o"},
                    {"id": "gpt-4.1-mini", "label": "GPT-4.1 Mini"},
                ],
            },
            {
                "provider": "google",
                "label": "Google Gemini",
                "configured": is_ready("google"),
                "models": [
                    {"id": "gemini-2.5-flash", "label": "Gemini 2.5 Flash"},
                    {"id": "gemini-2.5-pro", "label": "Gemini 2.5 Pro"},
                ],
            },
            {
                "provider": "anthropic",
                "label": "Anthropic Claude",
                "configured": is_ready("anthropic"),
                "models": [
                    {"id": "claude-sonnet-4-5", "label": "Claude Sonnet 4.5"},
                    {"id": "claude-haiku-4-5", "label": "Claude Haiku 4.5"},
                ],
            },
            {
                "provider": "groq",
                "label": "Groq",
                "configured": is_ready("groq"),
                "models": [
                    {"id": "llama-3.3-70b-versatile", "label": "Llama 3.3 70B"},
                    {"id": "llama-3.1-8b-instant", "label": "Llama 3.1 8B Instant"},
                ],
            },
            {
                "provider": "openrouter",
                "label": "OpenRouter",
                "configured": is_ready("openrouter"),
                "models": [
                    {"id": "openai/gpt-4o-mini", "label": "OpenAI GPT-4o Mini (via OpenRouter)"},
                    {"id": "anthropic/claude-sonnet-4.5", "label": "Claude Sonnet 4.5 (via OpenRouter)"},
                    {"id": "google/gemini-2.5-flash", "label": "Gemini 2.5 Flash (via OpenRouter)"},
                ],
            },
            {
                "provider": "custom_openai",
                "label": "Local / OpenAI-Compatible (Ollama / vLLM)",
                "configured": True,
                "models": [
                    {"id": "llama3.1:8b", "label": "Ollama Llama 3.1 8B"},
                    {"id": "qwen2.5:14b", "label": "Ollama Qwen 2.5 14B"},
                ],
            },
        ],
        "tts": [
            {
                "provider": "cartesia",
                "label": "Cartesia Sonic",
                "configured": is_ready("cartesia"),
                "models": [
                    {"id": "sonic-2", "label": "Sonic 2"},
                    {"id": "sonic-turbo", "label": "Sonic Turbo"},
                ],
                "voices": [
                    {"id": "f786b574-daa5-4673-aa0c-cbe3e8534c02", "label": "Katie (Default)"},
                    {"id": "a0e99841-438c-4a64-b679-ae501e7d6091", "label": "Barbershop Man"},
                ],
            },
            {
                "provider": "openai",
                "label": "OpenAI TTS",
                "configured": is_ready("openai"),
                "models": [
                    {"id": "gpt-4o-mini-tts", "label": "GPT-4o Mini TTS"},
                    {"id": "tts-1", "label": "TTS-1"},
                ],
                "voices": [
                    {"id": "alloy", "label": "Alloy"},
                    {"id": "ash", "label": "Ash"},
                    {"id": "coral", "label": "Coral"},
                    {"id": "sage", "label": "Sage"},
                    {"id": "verse", "label": "Verse"},
                ],
            },
            {
                "provider": "elevenlabs",
                "label": "ElevenLabs",
                "configured": is_ready("elevenlabs"),
                "models": [
                    {"id": "eleven_flash_v2_5", "label": "Flash v2.5"},
                    {"id": "eleven_turbo_v2_5", "label": "Turbo v2.5"},
                ],
                "voices": [
                    {"id": "21m00Tcm4TlvDq8ikWAM", "label": "Rachel"},
                    {"id": "EXAVITQu4vr4xnSDxMaL", "label": "Sarah"},
                ],
            },
            {
                "provider": "openrouter",
                "label": "OpenRouter",
                "configured": is_ready("openrouter"),
                "models": [
                    {"id": "openai/gpt-4o-mini", "label": "OpenAI GPT-4o Mini (via OpenRouter)"},
                    {"id": "anthropic/claude-sonnet-4.5", "label": "Claude Sonnet 4.5 (via OpenRouter)"},
                    {"id": "google/gemini-2.5-flash", "label": "Gemini 2.5 Flash (via OpenRouter)"},
                ],
            },
            {
                "provider": "custom_openai",
                "label": "Local / OpenAI-Compatible (Kokoro / Piper)",
                "configured": True,
                "models": [
                    {"id": "kokoro", "label": "Kokoro TTS"},
                ],
                "voices": [
                    {"id": "af_heart", "label": "af_heart"},
                    {"id": "am_adam", "label": "am_adam"},
                ],
            },
        ],
        "sts": [
            {
                "provider": "openai",
                "label": "OpenAI Realtime (STS)",
                "configured": is_ready("openai"),
                "models": [
                    {"id": "gpt-4o-realtime-preview", "label": "GPT-4o Realtime"},
                    {"id": "gpt-realtime", "label": "GPT Realtime"},
                ],
                "voices": [
                    {"id": "alloy", "label": "Alloy"},
                    {"id": "ash", "label": "Ash"},
                    {"id": "coral", "label": "Coral"},
                    {"id": "marin", "label": "Marin"},
                    {"id": "sage", "label": "Sage"},
                    {"id": "verse", "label": "Verse"},
                ],
            },
            {
                "provider": "google",
                "label": "Google Gemini Live (STS)",
                "configured": is_ready("google"),
                "models": [
                    {"id": "gemini-3.8-live", "label": "Gemini 3.8 Live"},
                    {"id": "gemini-2.5-flash-native-audio-preview-09-2025", "label": "Gemini 2.5 Flash Live"},
                    {"id": "gemini-2.0-flash-exp", "label": "Gemini 2.0 Flash Live"},
                ],
                "voices": [
                    {"id": "Puck", "label": "Puck"},
                    {"id": "Charon", "label": "Charon"},
                    {"id": "Kore", "label": "Kore"},
                    {"id": "Fenrir", "label": "Fenrir"},
                    {"id": "Aoede", "label": "Aoede"},
                ],
            },
        ],
    }
