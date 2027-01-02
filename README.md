# Prelegal

A platform for drafting common legal agreements.

## Status

🚧 **In progress.** This project is under active development and is expected to be completed by 8 January 2027.

Chat with an AI assistant that helps you choose one of 11 agreements and fills it in, review it and download it as a PDF. Have a lawyer review an agreement before you sign it. The login screen is a placeholder that lets everyone in.

## Getting started

The chat needs an [OpenRouter](https://openrouter.ai) API key with some credit. Put it in a `.env` file in the project root:

```sh
OPENROUTER_API_KEY=...
```

Chat messages and the details of the agreement are sent to OpenRouter and the AI provider it uses.

Then, with [Docker](https://docs.docker.com/get-docker/) running (Compose 2.24 or later):

| | Start | Stop |
| --- | --- | --- |
| Mac | `scripts/start-mac.sh` | `scripts/stop-mac.sh` |
| Linux | `scripts/start-linux.sh` | `scripts/stop-linux.sh` |
| Windows | `scripts/start-windows.ps1` | `scripts/stop-windows.ps1` |

Then open http://localhost:8000.

The database is temporary: it is recreated, empty, every time the app starts.

## How it fits together

- [`frontend/`](frontend/README.md): a Next.js app, exported as static files.
- [`backend/`](backend/README.md): a FastAPI app that serves the API under `/api`, the exported frontend and a SQLite database.
- [`templates/`](templates): the standard terms by Common Paper, listed in `catalog.json`.
- [`documents/`](documents): one file per agreement with the values it needs, used by both the frontend and the backend.
- `Dockerfile` and `docker-compose.yml`: package both as one container.

`scripts/test-container.sh` checks the running container from start to stop. The frontend and backend each have their own tests too.

## Changing or adding an agreement

Each file in `documents/` defines the parties' roles and the fields of one agreement: what the AI is told about them, which are optional and which depend on another. The types in `frontend/src/lib/documents/definition.ts` describe the format.

To add an agreement, put its standard terms in `templates/`, add them to `catalog.json` and define its fields in `documents/`. The tests check that every value the terms refer to has a field.

Common Paper only provides a cover page for the Mutual NDA. The others are generated from the fields, and which fields are required is our own reading of the terms.

## License

Released under the [MIT License](LICENSE).

The agreement templates in [`templates/`](templates) are by [Common Paper](https://commonpaper.com) and are licensed under [CC BY 4.0](templates/LICENSE.txt).
