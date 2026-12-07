import io
from pathlib import Path
from uuid import UUID

from docx import Document as DocxDocument
from openai import AsyncOpenAI
from pypdf import PdfReader
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.db.models import DocumentChunk, KnowledgeDocument, ProviderConfig, agent_documents

SUPPORTED_EXTENSIONS = {".pdf", ".txt", ".md", ".csv", ".json", ".docx"}


def extract_text_from_bytes(filename: str, content: bytes) -> str:
    """Extract plain text from PDF, DOCX, or UTF-8 text/markdown files."""
    ext = Path(filename).suffix.lower()
    if ext not in SUPPORTED_EXTENSIONS:
        raise ValueError(f"Unsupported file type '{ext}'. Allowed: {sorted(SUPPORTED_EXTENSIONS)}")

    if ext == ".pdf":
        reader = PdfReader(io.BytesIO(content))
        pages = []
        for idx, page in enumerate(reader.pages, start=1):
            text = (page.extract_text() or "").strip()
            if text:
                pages.append(f"[Page {idx}]\n{text}")
        return "\n\n".join(pages)

    if ext == ".docx":
        doc = DocxDocument(io.BytesIO(content))
        paragraphs = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
        return "\n\n".join(paragraphs)

    return content.decode("utf-8", errors="replace")


def chunk_text(text: str, chunk_size: int = 1200, overlap: int = 200) -> list[str]:
    """Split text into overlapping chunks along natural whitespace boundaries."""
    cleaned = "\n".join(line.rstrip() for line in text.splitlines()).strip()
    if not cleaned:
        return []

    chunks: list[str] = []
    start = 0
    length = len(cleaned)

    while start < length:
        end = min(start + chunk_size, length)
        if end < length:
            # Prefer breaking on paragraph or sentence/space near the end of window
            split_at = cleaned.rfind("\n\n", start + chunk_size // 2, end)
            if split_at == -1:
                split_at = cleaned.rfind(" ", start + chunk_size // 2, end)
            if split_at != -1:
                end = split_at

        piece = cleaned[start:end].strip()
        if piece:
            chunks.append(piece)

        if end >= length:
            break
        start = max(end - overlap, start + 1)

    return chunks


OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1"


async def _get_provider_override(db: AsyncSession, provider: str) -> ProviderConfig | None:
    row = (
        await db.execute(select(ProviderConfig).where(ProviderConfig.provider == provider))
    ).scalar_one_or_none()
    if row and row.is_enabled:
        return row
    return None


async def _get_embedding_client(db: AsyncSession) -> tuple[AsyncOpenAI, str]:
    """Resolve OpenAI, OpenRouter, or OpenAI-compatible client for embeddings."""
    settings = get_settings()
    pref = settings.rag_embedding_provider.lower().strip()

    openai_row = await _get_provider_override(db, "openai")
    openrouter_row = await _get_provider_override(db, "openrouter")

    openai_key = (openai_row.api_key if openai_row and openai_row.api_key else "") or settings.openai_api_key
    openai_url = openai_row.base_url if openai_row and openai_row.base_url else None

    openrouter_key = (
        (openrouter_row.api_key if openrouter_row and openrouter_row.api_key else "")
        or settings.openrouter_api_key
    )
    openrouter_url = (
        openrouter_row.base_url if openrouter_row and openrouter_row.base_url else OPENROUTER_BASE_URL
    )

    use_openrouter = pref == "openrouter" or (
        pref == "auto" and not (openai_key or openai_url) and bool(openrouter_key)
    )

    if use_openrouter:
        if not openrouter_key:
            raise ValueError("OPENROUTER_API_KEY is required when RAG_EMBEDDING_PROVIDER=openrouter.")
        model = settings.rag_embedding_model or "openai/text-embedding-3-small"
        client = AsyncOpenAI(
            api_key=openrouter_key,
            base_url=openrouter_url,
            default_headers={"X-Title": "LiveKit Telephony Studio"},
        )
        return client, model

    if not openai_key and not openai_url:
        raise ValueError(
            "OPENAI_API_KEY or OPENROUTER_API_KEY is required for RAG embeddings."
        )

    model = settings.rag_embedding_model or "text-embedding-3-small"
    client = AsyncOpenAI(api_key=openai_key or "local-key", base_url=openai_url)
    return client, model


async def embed_texts(db: AsyncSession, texts: list[str]) -> list[list[float]]:
    """Generate embeddings in batches matching settings.embedding_dim."""
    if not texts:
        return []

    settings = get_settings()
    client, model = await _get_embedding_client(db)
    vectors: list[list[float]] = []

    batch_size = 64
    for i in range(0, len(texts), batch_size):
        batch = texts[i : i + batch_size]
        kwargs: dict = {"model": model, "input": batch}
        if "text-embedding-3-" in model:
            kwargs["dimensions"] = settings.embedding_dim
        resp = await client.embeddings.create(**kwargs)
        vectors.extend(item.embedding for item in resp.data)

    return vectors


async def index_document(
    db: AsyncSession,
    doc: KnowledgeDocument,
    raw_bytes: bytes,
) -> KnowledgeDocument:
    """Parse, chunk, embed, and persist DocumentChunks for an uploaded document."""
    try:
        doc.status = "indexing"
        await db.commit()

        text = extract_text_from_bytes(doc.filename, raw_bytes)
        doc.content = text
        chunks = chunk_text(text)
        if not chunks:
            raise ValueError("No extractable text found in document.")

        vectors = await embed_texts(db, chunks)

        for idx, (chunk_str, vec) in enumerate(zip(chunks, vectors, strict=True)):
            db.add(
                DocumentChunk(
                    document_id=doc.id,
                    chunk_index=idx,
                    content=chunk_str,
                    embedding=vec,
                    chunk_metadata={"filename": doc.filename, "chunk_index": idx},
                )
            )

        doc.status = "ready"
        doc.chunk_count = len(chunks)
        doc.error_message = None
        await db.commit()
        await db.refresh(doc)
        return doc
    except Exception as exc:
        await db.rollback()
        doc.status = "failed"
        doc.error_message = str(exc)
        db.add(doc)
        await db.commit()
        await db.refresh(doc)
        return doc


async def query_agent_knowledge(
    db: AsyncSession,
    agent_id: UUID,
    query: str,
    top_k: int = 4,
) -> list[dict]:
    """Perform pgvector cosine similarity search scoped to a single agent."""
    vectors = await embed_texts(db, [query])
    if not vectors:
        return []
    query_vec = vectors[0]

    distance_expr = DocumentChunk.embedding.cosine_distance(query_vec)
    stmt = (
        select(DocumentChunk, KnowledgeDocument.filename, distance_expr.label("distance"))
        .join(KnowledgeDocument, DocumentChunk.document_id == KnowledgeDocument.id)
        .join(agent_documents, agent_documents.c.document_id == KnowledgeDocument.id)
        .where(agent_documents.c.agent_id == agent_id)
        .order_by(distance_expr.asc())
        .limit(top_k)
    )
    rows = (await db.execute(stmt)).all()

    return [
        {
            "document_id": str(chunk.document_id),
            "filename": filename,
            "chunk_index": chunk.chunk_index,
            "content": chunk.content,
            "score": round(max(0.0, 1.0 - float(distance)), 4),
        }
        for chunk, filename, distance in rows
    ]
