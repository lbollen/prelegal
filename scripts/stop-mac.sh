#!/usr/bin/env bash
# Stops Prelegal and discards its temporary database. Also used by stop-linux.sh.
set -euo pipefail
compose_file="$(cd "$(dirname "$0")/.." && pwd)/docker-compose.yml"

docker compose -f "$compose_file" down
