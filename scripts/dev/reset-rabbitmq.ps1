Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$composeFile = "deploy/compose/docker-compose.yml"
$volumeName = "cloudtenants_rabbitmq-data"

docker compose -f $composeFile stop rabbitmq
if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}

docker compose -f $composeFile rm -f rabbitmq
if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}

docker volume inspect $volumeName *> $null
if ($LASTEXITCODE -eq 0) {
  docker volume rm $volumeName
  if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
  }
}
