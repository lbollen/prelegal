# The build context is the repo root: both parts read files outside their own directory.
FROM node:24-slim AS frontend
WORKDIR /app/frontend
ENV NEXT_TELEMETRY_DISABLED=1
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
COPY catalog.json /app/
COPY documents/ /app/documents/
COPY templates/ /app/templates/
RUN npm run build

FROM python:3.13-slim
COPY --from=ghcr.io/astral-sh/uv:0.14.0 /uv /usr/local/bin/uv
WORKDIR /app/backend
ENV PYTHONUNBUFFERED=1 UV_COMPILE_BYTECODE=1 UV_PYTHON_DOWNLOADS=never
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --locked --no-dev --no-cache
COPY backend/app ./app
COPY catalog.json /app/
COPY documents/ /app/documents/
COPY --from=frontend /app/frontend/out /app/static
RUN useradd --system app && mkdir /app/data && chown app /app/data
ENV PRELEGAL_STATIC_DIR=/app/static PRELEGAL_DATABASE_PATH=/app/data/prelegal.db
USER app
EXPOSE 8000
HEALTHCHECK --interval=5s --timeout=3s --retries=6 \
  CMD [".venv/bin/python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=2)"]
# One worker only: each worker would recreate the database when it starts.
CMD [".venv/bin/uvicorn", "app.main:create_app", "--factory", "--host", "0.0.0.0", "--port", "8000"]
