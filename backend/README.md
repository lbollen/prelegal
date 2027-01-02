# Prelegal backend

A FastAPI app, managed with [uv](https://docs.astral.sh/uv/), that serves the API, the exported frontend and a temporary SQLite database.

```sh
uv run uvicorn app.main:create_app --factory --reload   # http://localhost:8000
uv run pytest
```

It serves the frontend from `../frontend/out` if that was built before the server started.

## How it works

- `app/main.py` creates the app. API routes live in `app/routers/`, under `/api`; API docs are at `/api/docs`.
- `app/db.py` holds the schema. The database is deleted and recreated at every start, so run only one worker.
- `app/config.py` reads the settings `PRELEGAL_DATABASE_PATH` and `PRELEGAL_STATIC_DIR`.
