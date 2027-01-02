# Builds and starts Prelegal, and waits until it is ready.
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Write-Host "Docker was not found. Please install it first."
    exit 1
}
$composeFile = Join-Path (Split-Path $PSScriptRoot -Parent) "docker-compose.yml"

docker compose -f $composeFile up --detach --build --wait --wait-timeout 60
if ($LASTEXITCODE -ne 0) {
    docker compose -f $composeFile logs --tail 50
    Write-Host "Prelegal could not be started. Is Docker running, and is port 8000 free?"
    exit 1
}
Write-Host "Prelegal is running at http://localhost:8000"
