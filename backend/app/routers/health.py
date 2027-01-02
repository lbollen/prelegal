import logging
import sqlite3

from fastapi import APIRouter, HTTPException, Request

from app.db import connect

logger = logging.getLogger(__name__)
router = APIRouter()


@router.get("/health")
def health(request: Request) -> dict[str, str]:
    try:
        with connect(request.app.state.settings.database_path) as connection:
            connection.execute("SELECT 1 FROM users LIMIT 1")
    except sqlite3.Error:
        logger.exception("Health check could not query the database")
        raise HTTPException(status_code=503, detail="Database unavailable")
    return {"status": "ok"}
