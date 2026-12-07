import json
import secrets
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from livekit import api
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.config import get_settings
from app.db.models import Agent, KnowledgeDocument, ProviderConfig
from app.db.session import get_db
from app.schemas.agent import AgentCreate, AgentRead, AgentUpdate

router = APIRouter(prefix="/api/agents", tags=["agents"])


async def _require_documents(
    db: AsyncSession, document_ids: list[UUID]
) -> list[KnowledgeDocument]:
    if not document_ids:
        return []
    unique_ids = list(dict.fromkeys(document_ids))
    rows = (
        await db.execute(select(KnowledgeDocument).where(KnowledgeDocument.id.in_(unique_ids)))
    ).scalars().all()
    if len(rows) != len(unique_ids):
        found = {d.id for d in rows}
        missing = [str(did) for did in unique_ids if did not in found]
        raise HTTPException(status_code=404, detail=f"Document(s) not found: {', '.join(missing)}")
    return list(rows)


async def _validate_transfer_rules(
    db: AsyncSession,
    rules: list[dict],
    self_agent_id: UUID | None = None,
) -> None:
    """Verify target agents referenced by agent-type transfer rules exist and do not self-reference."""
    target_ids: list[UUID] = []
    for rule in rules:
        if rule.get("destination_type") == "agent":
            target_id = UUID(str(rule["destination"]))
            if self_agent_id is not None and target_id == self_agent_id:
                raise HTTPException(
                    status_code=400,
                    detail="An agent cannot have a transfer rule targeting itself.",
                )
            target_ids.append(target_id)

    if not target_ids:
        return

    unique_ids = list(dict.fromkeys(target_ids))
    rows = (
        await db.execute(select(Agent.id).where(Agent.id.in_(unique_ids)))
    ).scalars().all()
    if len(rows) != len(unique_ids):
        found = set(rows)
        missing = [str(aid) for aid in unique_ids if aid not in found]
        raise HTTPException(
            status_code=404,
            detail=f"Transfer target agent(s) not found: {', '.join(missing)}",
        )


async def _get_agent_or_404(db: AsyncSession, agent_id: UUID) -> Agent:
    agent = (
        await db.execute(
            select(Agent).options(selectinload(Agent.documents)).where(Agent.id == agent_id)
        )
    ).scalar_one_or_none()
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")
    return agent


@router.get("", response_model=list[AgentRead])
async def list_agents(db: AsyncSession = Depends(get_db)) -> list[Agent]:
    """List all configured telephony agents."""
    rows = (
        await db.execute(
            select(Agent).options(selectinload(Agent.documents)).order_by(Agent.created_at.desc())
        )
    ).scalars().all()
    return list(rows)


@router.post("", response_model=AgentRead, status_code=status.HTTP_201_CREATED)
async def create_agent(payload: AgentCreate, db: AsyncSession = Depends(get_db)) -> Agent:
    """Create a new telephony agent."""
    data = payload.model_dump()
    doc_ids = data.pop("document_ids", [])
    await _validate_transfer_rules(db, data.get("transfer_rules", []))
    documents = await _require_documents(db, doc_ids)
    agent = Agent(**data, documents=documents)
    db.add(agent)
    await db.commit()
    await db.refresh(agent, attribute_names=["documents"])
    return agent


@router.get("/{agent_id}", response_model=AgentRead)
async def get_agent(agent_id: UUID, db: AsyncSession = Depends(get_db)) -> Agent:
    """Fetch a single agent by ID."""
    return await _get_agent_or_404(db, agent_id)


@router.get("/{agent_id}/runtime")
async def get_agent_runtime_config(
    agent_id: UUID, db: AsyncSession = Depends(get_db)
) -> dict:
    """Return agent config and enabled provider overrides for the agent worker."""
    agent = await _get_agent_or_404(db, agent_id)

    provider_rows = (
        await db.execute(
            select(ProviderConfig).where(ProviderConfig.is_enabled.is_(True))
        )
    ).scalars().all()
    providers = {
        row.provider: {
            "base_url": row.base_url,
            "api_key": row.api_key,
            "extra_config": row.extra_config,
        }
        for row in provider_rows
    }

    return {
        "agent": AgentRead.model_validate(agent).model_dump(mode="json"),
        "providers": providers,
    }


@router.post("/{agent_id}/test-token")
async def create_agent_test_token(
    agent_id: UUID, db: AsyncSession = Depends(get_db)
) -> dict:
    """Mint a short-lived WebRTC token that dispatches this agent for browser testing."""
    agent = await db.get(Agent, agent_id)
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")

    settings = get_settings()
    if not settings.livekit_api_key or not settings.livekit_api_secret:
        raise HTTPException(status_code=500, detail="LiveKit API credentials not configured")

    ws_url = settings.livekit_url
    if ws_url.startswith("https://"):
        ws_url = "wss://" + ws_url[len("https://") :]
    elif ws_url.startswith("http://"):
        ws_url = "ws://" + ws_url[len("http://") :]

    room_name = f"test-{str(agent_id)[:8]}-{secrets.token_hex(3)}"
    token = (
        api.AccessToken(settings.livekit_api_key, settings.livekit_api_secret)
        .with_identity(f"tester-{secrets.token_hex(3)}")
        .with_name("Browser Tester")
        .with_grants(api.VideoGrants(room_join=True, room=room_name))
        .with_room_config(
            api.RoomConfiguration(
                agents=[
                    api.RoomAgentDispatch(
                        agent_name="studio-telephony-agent",
                        metadata=json.dumps({"agent_id": str(agent_id)}),
                    )
                ]
            )
        )
        .to_jwt()
    )

    return {
        "url": ws_url,
        "token": token,
        "room_name": room_name,
        "agent_name": agent.name,
    }


@router.patch("/{agent_id}", response_model=AgentRead)
async def update_agent(
    agent_id: UUID, payload: AgentUpdate, db: AsyncSession = Depends(get_db)
) -> Agent:
    """Partially update an existing agent."""
    agent = await _get_agent_or_404(db, agent_id)

    updates = payload.model_dump(exclude_unset=True)
    if "transfer_rules" in updates:
        await _validate_transfer_rules(db, updates["transfer_rules"], self_agent_id=agent_id)
    doc_ids = updates.pop("document_ids", None)
    if doc_ids is not None:
        agent.documents = await _require_documents(db, doc_ids)

    for field, value in updates.items():
        setattr(agent, field, value)

    await db.commit()
    await db.refresh(agent, attribute_names=["documents"])
    return agent


@router.delete("/{agent_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_agent(agent_id: UUID, db: AsyncSession = Depends(get_db)) -> None:
    """Delete an agent and its associated RAG documents/chunks."""
    agent = await db.get(Agent, agent_id)
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")
    await db.delete(agent)
    await db.commit()
