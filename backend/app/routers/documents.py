from pathlib import Path
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload, undefer

from app.db.models import Agent, DocumentChunk, KnowledgeDocument, agent_documents
from app.db.session import get_db
from app.schemas.rag import (
    DocumentAssignmentsUpdate,
    DocumentContentRead,
    KnowledgeDocumentRead,
    RagChunkResult,
    RagQueryRequest,
)
from app.services.rag import SUPPORTED_EXTENSIONS, index_document, query_agent_knowledge

router = APIRouter(prefix="/api", tags=["rag"])

MAX_UPLOAD_BYTES = 20 * 1024 * 1024  # 20 MB


async def _require_agent(db: AsyncSession, agent_id: UUID) -> Agent:
    agent = await db.get(Agent, agent_id)
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")
    return agent


async def _require_agents(db: AsyncSession, agent_ids: list[UUID]) -> list[Agent]:
    if not agent_ids:
        return []
    unique_ids = list(dict.fromkeys(agent_ids))
    rows = (await db.execute(select(Agent).where(Agent.id.in_(unique_ids)))).scalars().all()
    if len(rows) != len(unique_ids):
        found = {a.id for a in rows}
        missing = [str(aid) for aid in unique_ids if aid not in found]
        raise HTTPException(status_code=404, detail=f"Agent(s) not found: {', '.join(missing)}")
    return list(rows)


async def _get_document_or_404(db: AsyncSession, doc_id: UUID) -> KnowledgeDocument:
    doc = (
        await db.execute(
            select(KnowledgeDocument)
            .options(selectinload(KnowledgeDocument.agents))
            .where(KnowledgeDocument.id == doc_id)
        )
    ).scalar_one_or_none()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    return doc


async def _create_and_index_document(
    db: AsyncSession,
    file: UploadFile,
    agents: list[Agent],
) -> KnowledgeDocument:
    filename = file.filename or "untitled.txt"
    ext = Path(filename).suffix.lower()
    if ext not in SUPPORTED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{ext}'. Allowed: {sorted(SUPPORTED_EXTENSIONS)}",
        )

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="File exceeds 20 MB limit")

    doc = KnowledgeDocument(
        filename=filename,
        mime_type=file.content_type or "application/octet-stream",
        file_size=len(raw_bytes),
        status="pending",
        agents=agents,
    )
    db.add(doc)
    await db.commit()
    await db.refresh(doc)

    doc = await index_document(db, doc, raw_bytes)
    await db.refresh(doc, attribute_names=["agents"])
    return doc


@router.get("/documents", response_model=list[KnowledgeDocumentRead])
async def list_all_documents(db: AsyncSession = Depends(get_db)) -> list[KnowledgeDocument]:
    """List all knowledge base documents and their assigned agents."""
    rows = (
        await db.execute(
            select(KnowledgeDocument)
            .options(selectinload(KnowledgeDocument.agents))
            .order_by(KnowledgeDocument.created_at.desc())
        )
    ).scalars().all()
    return list(rows)


@router.post(
    "/documents",
    response_model=KnowledgeDocumentRead,
    status_code=status.HTTP_201_CREATED,
)
async def upload_global_document(
    file: UploadFile = File(...),
    agent_ids: list[UUID] = Form(default=[]),
    db: AsyncSession = Depends(get_db),
) -> KnowledgeDocument:
    """Upload, parse, chunk, and embed a document, optionally assigning it to agents."""
    agents = await _require_agents(db, agent_ids)
    return await _create_and_index_document(db, file, agents)


@router.get("/documents/{doc_id}/content", response_model=DocumentContentRead)
async def get_document_content(
    doc_id: UUID,
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50000, ge=1000, le=200000),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Return paginated extracted full text (or legacy chunks) for a knowledge document."""
    doc = (
        await db.execute(
            select(KnowledgeDocument)
            .options(undefer(KnowledgeDocument.content))
            .where(KnowledgeDocument.id == doc_id)
        )
    ).scalar_one_or_none()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    if doc.content is not None:
        total_length = len(doc.content)
        slice_text = doc.content[offset : offset + limit]
        return {
            "id": doc.id,
            "filename": doc.filename,
            "status": doc.status,
            "chunk_count": doc.chunk_count,
            "content": slice_text,
            "total_length": total_length,
            "offset": offset,
            "has_more": (offset + len(slice_text)) < total_length,
            "chunks": [],
        }

    chunks = (
        await db.execute(
            select(DocumentChunk)
            .where(DocumentChunk.document_id == doc_id)
            .order_by(DocumentChunk.chunk_index.asc())
        )
    ).scalars().all()

    return {
        "id": doc.id,
        "filename": doc.filename,
        "status": doc.status,
        "chunk_count": doc.chunk_count,
        "content": None,
        "total_length": 0,
        "offset": 0,
        "has_more": False,
        "chunks": [
            {"chunk_index": c.chunk_index, "content": c.content} for c in chunks
        ],
    }


@router.put("/documents/{doc_id}/agents", response_model=KnowledgeDocumentRead)
async def set_document_agents(
    doc_id: UUID,
    payload: DocumentAssignmentsUpdate,
    db: AsyncSession = Depends(get_db),
) -> KnowledgeDocument:
    """Replace the list of agents assigned to a knowledge document."""
    doc = await _get_document_or_404(db, doc_id)
    doc.agents = await _require_agents(db, payload.agent_ids)
    await db.commit()
    await db.refresh(doc, attribute_names=["agents"])
    return doc


@router.delete("/documents/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_global_document(
    doc_id: UUID, db: AsyncSession = Depends(get_db)
) -> None:
    """Delete a knowledge document and all its indexed vector chunks."""
    doc = await db.get(KnowledgeDocument, doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    await db.delete(doc)
    await db.commit()


@router.get("/agents/{agent_id}/documents", response_model=list[KnowledgeDocumentRead])
async def list_documents(
    agent_id: UUID, db: AsyncSession = Depends(get_db)
) -> list[KnowledgeDocument]:
    """List all knowledge base documents assigned to an agent."""
    await _require_agent(db, agent_id)
    rows = (
        await db.execute(
            select(KnowledgeDocument)
            .join(agent_documents, agent_documents.c.document_id == KnowledgeDocument.id)
            .options(selectinload(KnowledgeDocument.agents))
            .where(agent_documents.c.agent_id == agent_id)
            .order_by(KnowledgeDocument.created_at.desc())
        )
    ).scalars().all()
    return list(rows)


@router.post(
    "/agents/{agent_id}/documents",
    response_model=KnowledgeDocumentRead,
    status_code=status.HTTP_201_CREATED,
)
async def upload_document(
    agent_id: UUID,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
) -> KnowledgeDocument:
    """Upload, parse, chunk, and embed a document and assign it to an agent."""
    agent = await _require_agent(db, agent_id)
    return await _create_and_index_document(db, file, [agent])


@router.post("/agents/{agent_id}/documents/{doc_id}", response_model=KnowledgeDocumentRead)
async def assign_document_to_agent(
    agent_id: UUID,
    doc_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> KnowledgeDocument:
    """Assign an existing knowledge document to an agent."""
    agent = await _require_agent(db, agent_id)
    doc = await _get_document_or_404(db, doc_id)
    if all(a.id != agent.id for a in doc.agents):
        doc.agents.append(agent)
        await db.commit()
        await db.refresh(doc, attribute_names=["agents"])
    return doc


@router.delete("/agents/{agent_id}/documents/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
async def unassign_document_from_agent(
    agent_id: UUID, doc_id: UUID, db: AsyncSession = Depends(get_db)
) -> None:
    """Unassign a knowledge document from an agent without deleting the document."""
    await _require_agent(db, agent_id)
    doc = await _get_document_or_404(db, doc_id)
    remaining = [a for a in doc.agents if a.id != agent_id]
    if len(remaining) == len(doc.agents):
        raise HTTPException(status_code=404, detail="Document is not assigned to this agent")
    doc.agents = remaining
    await db.commit()


@router.post("/agents/{agent_id}/rag/query", response_model=list[RagChunkResult])
async def query_rag(
    agent_id: UUID,
    payload: RagQueryRequest,
    db: AsyncSession = Depends(get_db),
) -> list[dict]:
    """Run a similarity search against an agent's assigned knowledge base."""
    await _require_agent(db, agent_id)
    try:
        return await query_agent_knowledge(db, agent_id, payload.query, payload.top_k)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
