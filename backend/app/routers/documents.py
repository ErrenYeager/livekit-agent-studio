from pathlib import Path
from uuid import UUID

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Agent, KnowledgeDocument
from app.db.session import get_db
from app.schemas.rag import KnowledgeDocumentRead, RagChunkResult, RagQueryRequest
from app.services.rag import SUPPORTED_EXTENSIONS, index_document, query_agent_knowledge

router = APIRouter(prefix="/api/agents/{agent_id}", tags=["rag"])

MAX_UPLOAD_BYTES = 20 * 1024 * 1024  # 20 MB


async def _require_agent(db: AsyncSession, agent_id: UUID) -> Agent:
    agent = await db.get(Agent, agent_id)
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")
    return agent


@router.get("/documents", response_model=list[KnowledgeDocumentRead])
async def list_documents(
    agent_id: UUID, db: AsyncSession = Depends(get_db)
) -> list[KnowledgeDocument]:
    """List all knowledge base documents attached to an agent."""
    await _require_agent(db, agent_id)
    rows = (
        await db.execute(
            select(KnowledgeDocument)
            .where(KnowledgeDocument.agent_id == agent_id)
            .order_by(KnowledgeDocument.created_at.desc())
        )
    ).scalars().all()
    return list(rows)


@router.post(
    "/documents",
    response_model=KnowledgeDocumentRead,
    status_code=status.HTTP_201_CREATED,
)
async def upload_document(
    agent_id: UUID,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
) -> KnowledgeDocument:
    """Upload, parse, chunk, and embed a document into the agent's RAG store."""
    await _require_agent(db, agent_id)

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
        agent_id=agent_id,
        filename=filename,
        mime_type=file.content_type or "application/octet-stream",
        file_size=len(raw_bytes),
        status="pending",
    )
    db.add(doc)
    await db.commit()
    await db.refresh(doc)

    return await index_document(db, doc, raw_bytes)


@router.delete("/documents/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_document(
    agent_id: UUID, doc_id: UUID, db: AsyncSession = Depends(get_db)
) -> None:
    """Delete a knowledge document and all its indexed vector chunks."""
    doc = await db.get(KnowledgeDocument, doc_id)
    if not doc or doc.agent_id != agent_id:
        raise HTTPException(status_code=404, detail="Document not found")
    await db.delete(doc)
    await db.commit()


@router.post("/rag/query", response_model=list[RagChunkResult])
async def query_rag(
    agent_id: UUID,
    payload: RagQueryRequest,
    db: AsyncSession = Depends(get_db),
) -> list[dict]:
    """Run a similarity search against an agent's indexed knowledge base."""
    await _require_agent(db, agent_id)
    try:
        return await query_agent_knowledge(db, agent_id, payload.query, payload.top_k)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
