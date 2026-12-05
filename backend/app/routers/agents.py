from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Agent, ProviderConfig
from app.db.session import get_db
from app.schemas.agent import AgentCreate, AgentRead, AgentUpdate

router = APIRouter(prefix="/api/agents", tags=["agents"])


@router.get("", response_model=list[AgentRead])
async def list_agents(db: AsyncSession = Depends(get_db)) -> list[Agent]:
    """List all configured telephony agents."""
    rows = (await db.execute(select(Agent).order_by(Agent.created_at.desc()))).scalars().all()
    return list(rows)


@router.post("", response_model=AgentRead, status_code=status.HTTP_201_CREATED)
async def create_agent(payload: AgentCreate, db: AsyncSession = Depends(get_db)) -> Agent:
    """Create a new telephony agent."""
    agent = Agent(**payload.model_dump())
    db.add(agent)
    await db.commit()
    await db.refresh(agent)
    return agent


@router.get("/{agent_id}", response_model=AgentRead)
async def get_agent(agent_id: UUID, db: AsyncSession = Depends(get_db)) -> Agent:
    """Fetch a single agent by ID."""
    agent = await db.get(Agent, agent_id)
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")
    return agent


@router.get("/{agent_id}/runtime")
async def get_agent_runtime_config(
    agent_id: UUID, db: AsyncSession = Depends(get_db)
) -> dict:
    """Return agent config and enabled provider overrides for the agent worker."""
    agent = await db.get(Agent, agent_id)
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")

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


@router.patch("/{agent_id}", response_model=AgentRead)
async def update_agent(
    agent_id: UUID, payload: AgentUpdate, db: AsyncSession = Depends(get_db)
) -> Agent:
    """Partially update an existing agent."""
    agent = await db.get(Agent, agent_id)
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(agent, field, value)

    await db.commit()
    await db.refresh(agent)
    return agent


@router.delete("/{agent_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_agent(agent_id: UUID, db: AsyncSession = Depends(get_db)) -> None:
    """Delete an agent and its associated RAG documents/chunks."""
    agent = await db.get(Agent, agent_id)
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")
    await db.delete(agent)
    await db.commit()
