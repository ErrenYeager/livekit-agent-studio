from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_ENV_PATH = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    """Application configuration loaded from the project root .env file."""

    livekit_url: str = "http://localhost:7880"
    livekit_api_key: str = ""
    livekit_api_secret: str = ""

    database_url: str = "postgresql+asyncpg://livekit:livekit@localhost:5432/livekit_ui"
    embedding_dim: int = 1536
    rag_embedding_provider: str = "auto"  # "auto" | "openai" | "openrouter"
    rag_embedding_model: str = ""

    openai_api_key: str = ""
    openrouter_api_key: str = ""
    google_api_key: str = ""
    deepgram_api_key: str = ""
    anthropic_api_key: str = ""
    cartesia_api_key: str = ""
    elevenlabs_api_key: str = ""
    groq_api_key: str = ""

    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]

    model_config = SettingsConfigDict(
        env_file=str(ROOT_ENV_PATH),
        env_file_encoding="utf-8",
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()
