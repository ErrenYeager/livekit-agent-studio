import asyncio
import logging

from sqlalchemy import text

from app.db import models  # noqa: F401
from app.db.session import Base, engine

logger = logging.getLogger(__name__)


async def init_db() -> None:
    """Create pgvector extension and all ORM tables if they do not exist."""
    async with engine.begin() as conn:
        await conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
        await conn.run_sync(Base.metadata.create_all)
        # Migrate legacy single-agent document ownership into agent_documents
        await conn.execute(
            text(
                """
                DO $$
                BEGIN
                    IF EXISTS (
                        SELECT 1 FROM information_schema.columns
                        WHERE table_name = 'knowledge_documents' AND column_name = 'agent_id'
                    ) THEN
                        INSERT INTO agent_documents (agent_id, document_id)
                        SELECT agent_id, id FROM knowledge_documents
                        WHERE agent_id IS NOT NULL
                        ON CONFLICT DO NOTHING;

                        ALTER TABLE knowledge_documents ALTER COLUMN agent_id DROP NOT NULL;
                    END IF;

                    IF EXISTS (
                        SELECT 1 FROM information_schema.columns
                        WHERE table_name = 'document_chunks' AND column_name = 'agent_id'
                    ) THEN
                        ALTER TABLE document_chunks ALTER COLUMN agent_id DROP NOT NULL;
                    END IF;

                    ALTER TABLE knowledge_documents ADD COLUMN IF NOT EXISTS content TEXT;
                    ALTER TABLE agents ADD COLUMN IF NOT EXISTS transfer_enabled BOOLEAN NOT NULL DEFAULT FALSE;
                    ALTER TABLE agents ADD COLUMN IF NOT EXISTS transfer_rules JSONB NOT NULL DEFAULT '[]'::jsonb;
                    ALTER TABLE call_logs ADD COLUMN IF NOT EXISTS transfer_events JSONB NOT NULL DEFAULT '[]'::jsonb;
                END $$;
                """
            )
        )


if __name__ == "__main__":
    asyncio.run(init_db())
    print("Database initialized successfully.")
