# Stops Prelegal and discards its temporary database.
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Write-Host "Docker was not found. Please install it first."
    exit 1
}
$composeFile = Join-Path (Split-Path $PSScriptRoot -Parent) "docker-compose.yml"

docker compose -f $composeFile down
exit $LASTEXITCODE
