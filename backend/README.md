# Prelegal backend

A FastAPI app, managed with [uv](https://docs.astral.sh/uv/), that serves the API, including the AI chat, the exported frontend and a temporary SQLite database.

```sh
uv run --env-file ../.env uvicorn app.main:create_app --factory --reload   # http://localhost:8000
uv run pytest
```

It serves the frontend from `../frontend/out` if that was built before the server started.

## How it works

- `app/main.py` creates the app. API routes live in `app/routers/`, under `/api`; API docs are at `/api/docs`.
- `app/llm.py` calls the model through LiteLLM, OpenRouter and Cerebras, and is the only file that knows about them.
- `app/documents.py` loads `../documents` and `../catalog.json`, and builds the format of the AI's answers for each document.
- `app/prompts.py` holds the instructions the AI gets, for choosing a document and for drafting it.
- `app/routers/chat.py` answers `POST /api/chat`. It stores nothing: every request has the conversation and, once a document is chosen, its values and what is still missing. Tests never call the real model.
- `app/db.py` holds the schema. The database is deleted and recreated at every start, so run only one worker.
- `app/config.py` reads the settings `PRELEGAL_DATABASE_PATH`, `PRELEGAL_STATIC_DIR` and `OPENROUTER_API_KEY`. Without the key, only the chat is unavailable.
