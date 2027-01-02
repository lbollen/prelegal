# Prelegal Project

## Overview

This is a SaaS product to allow users to draft legal agreements based on templates in the templates directory.
The user can carry out AI chat in order to establish what document they want and how to fill in the fields.
The available documents are covered in the catalog.json file in the project root, included here:

@catalog.json

The overview above is the goal for V1. So far only the Mutual NDA is supported; see Implementation status at the end.

## Development process

When instructed to build a feature:
1. Use your Atlassian tools to read the feature instructions from Jira
2. Develop the feature - do not skip any step from the feature-dev 7 step process
3. Thoroughly test the feature with unit tests and integration tests and fix any issues
4. Submit a PR using your github tools

## AI design

When writing code to make calls to LLMs, use your Cerebras skill to use LiteLLM via OpenRouter to the `openrouter/openai/gpt-oss-120b` model with Cerebras as the inference provider. You should use Structured Outputs so that you can interpret the results and populate fields in the legal document.

There is an OPENROUTER_API_KEY in the .env file in the project root.

## Technical design

The entire project should be packaged into a Docker container.  
The backend should be in backend/ and be a uv project, using FastAPI.  
The frontend should be in frontend/  
The database should use SQLite and be created from scratch each time the Docker container is brought up, allowing for a users table with sign up and sign in (sign up and sign in are not built yet).  
The frontend is statically exported and served by FastAPI, so Next.js features that need a server are not available.  
There should be scripts in scripts/ for:  
```bash
# Mac
scripts/start-mac.sh    # Start
scripts/stop-mac.sh     # Stop

# Linux
scripts/start-linux.sh
scripts/stop-linux.sh

# Windows
scripts/start-windows.ps1
scripts/stop-windows.ps1
```
Backend available at http://localhost:8000

## Color Scheme
- Accent Yellow: `#ecad0a`
- Blue Primary: `#209dd7`
- Purple Secondary: `#753991` (submit buttons)
- Dark Navy: `#032147` (headings)
- Gray Text: `#888888`

## Implementation status

Last updated after PL-5 (2 January 2027).

Done:
- **PL-2**: agreement templates in `templates/` and `catalog.json`
- **PL-3**: Mutual NDA creator: live preview and PDF download, made in the browser
- **PL-4**: V1 foundation:
  - `backend/`: FastAPI app factory in `app/main.py`, with API routes in `app/routers/` under `/api`
  - SQLite with an empty `users` table (`app/db.py`), recreated at every app start, so run only one worker
  - `frontend/`: placeholder login at `/` that accepts anything and sends nothing; NDA creator at `/nda/`, with no access control
  - Brand colours defined in `frontend/src/app/globals.css` as `brand-*`; the PDF does not use them
  - One Docker Compose service, used by the start and stop scripts. The Windows scripts have not been tested yet
- **PL-5**: AI chat for the Mutual NDA, which replaced the form:
  - `POST /api/chat` (`app/routers/chat.py`) is stateless: the client sends the conversation, form and validation errors, and gets a reply plus only the changed fields
  - `app/llm.py` makes the LLM call for any document; `app/mnda.py` has the NDA fields and prompt
  - The frontend owns validation (`frontend/src/lib/mnda/form.ts`) and decides what is missing and when the PDF can be downloaded
  - Refreshing the page clears the chat. Tests never call the real model, so try prompt changes live

Not built yet:
- **PL-6**: the other document types
- **PL-7**: real sign up and sign in, saved documents, visual polish

Tests:
- Backend: `cd backend && uv run pytest`
- Frontend: `cd frontend && npm test && npm run lint && npm run build`
- Container: `scripts/test-container.sh` (stops the app when it finishes)
