Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

docker compose -f deploy/compose/docker-compose.yml up -d
