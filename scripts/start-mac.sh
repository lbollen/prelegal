#!/usr/bin/env bash
# Builds and starts Prelegal, and waits until it is ready. Also used by start-linux.sh.
set -euo pipefail
compose_file="$(cd "$(dirname "$0")/.." && pwd)/docker-compose.yml"

if ! docker compose -f "$compose_file" up --detach --build --wait --wait-timeout 60; then
  docker compose -f "$compose_file" logs --tail 50 || true
  echo "Prelegal could not be started. Is Docker running, and is port 8000 free?" >&2
  exit 1
fi
echo "Prelegal is running at http://localhost:8000"
