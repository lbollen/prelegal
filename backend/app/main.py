from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.config import REPO_ROOT, Settings, load_settings
from app.db import init_db
from app.documents import load_documents
from app.routers import chat, health
from app.static import FrontendFiles


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or load_settings()

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        init_db(settings.database_path)
        yield

    app = FastAPI(
        title="Prelegal",
        lifespan=lifespan,
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
        redoc_url=None,
    )
    app.state.settings = settings
    app.state.documents = load_documents(REPO_ROOT)
    app.include_router(health.router, prefix="/api")
    app.include_router(chat.router, prefix="/api")

    # Absent when only the API is being developed. Mounted last, as it matches every path.
    if settings.static_dir.is_dir():
        app.mount("/", FrontendFiles(directory=settings.static_dir, html=True), name="frontend")
    return app
