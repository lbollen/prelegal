# Prelegal

A platform for drafting common legal agreements.

## Status

🚧 **In progress.** This project is under active development and is expected to be completed by 8 January 2027.

It currently creates a Mutual NDA: chat with an AI assistant that fills in the agreement, review it and download it as a PDF. The login screen is a placeholder that lets everyone in.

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
- `Dockerfile` and `docker-compose.yml`: package both as one container.

`scripts/test-container.sh` checks the running container from start to stop. The frontend and backend each have their own tests too.

## License

Released under the [MIT License](LICENSE).

The agreement templates in [`templates/`](templates) are by [Common Paper](https://commonpaper.com) and are licensed under [CC BY 4.0](templates/LICENSE.txt).
