FROM python:3.13-slim

COPY --from=ghcr.io/astral-sh/uv:latest /uv /uvx /bin/

WORKDIR /app

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PYTHONUNBUFFERED=1

COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

COPY config.py session_factory.py agent_worker.py ./
RUN uv sync --frozen --no-dev && \
    /app/.venv/bin/python agent_worker.py download-files || true

CMD ["/app/.venv/bin/python", "agent_worker.py", "start"]
