param(
  [switch]$SkipStackStart
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$composeFile = Join-Path $repoRoot "deploy/compose/docker-compose.yml"
$services = @(
  "postgres",
  "redis",
  "rabbitmq",
  "auth-service",
  "billing-service",
  "saga-orchestrator",
  "tenant-service",
  "usage-service",
  "project-service",
  "audit-service",
  "gateway"
)

function Wait-HttpReady {
  param(
    [Parameter(Mandatory = $true)]
    [string]$Url,
    [int]$MaxAttempts = 60,
    [int]$DelaySeconds = 2
  )

  for ($attempt = 1; $attempt -le $MaxAttempts; $attempt++) {
    try {
      $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 5
      if ($response.StatusCode -ge 200 -and $response.StatusCode -lt 300) {
        Write-Host "Service ready: $Url"
        return
      }
    } catch {
      # Service is still starting.
    }

    Start-Sleep -Seconds $DelaySeconds
  }

  throw "Timed out waiting for HTTP readiness at $Url."
}

Push-Location $repoRoot
try {
  if (-not $SkipStackStart) {
    Write-Host "Starting smoke-test runtime stack..."
    & docker compose -f $composeFile up -d $services
    if ($LASTEXITCODE -ne 0) {
      throw "Could not start Docker Compose services for smoke tests."
    }
  }

  Wait-HttpReady -Url "http://localhost:8080/health"

  $k6 = Get-Command k6 -ErrorAction SilentlyContinue
  if (-not $k6) {
    throw "k6 is not installed or not on PATH. Install k6 before running smoke tests."
  }

  Write-Host "Running smoke/performance test suite..."
  & k6 run tests/load/k6-smoke.js
  if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
  }
}
finally {
  Pop-Location
}
