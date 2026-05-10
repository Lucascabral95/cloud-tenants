param(
  [switch]$SkipStackStart,
  [switch]$SkipMigrations
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$composeFile = Join-Path $repoRoot "deploy/compose/docker-compose.yml"
$infraServices = @(
  "postgres",
  "redis",
  "rabbitmq"
)
$runtimeServices = @(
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
    [Parameter(Mandatory = $true)]
    [string]$ServiceName,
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

  Write-ServiceDiagnostics -ServiceName $ServiceName
  throw "Timed out waiting for HTTP readiness at $Url."
}

function Write-ServiceDiagnostics {
  param(
    [Parameter(Mandatory = $true)]
    [string]$ServiceName
  )

  Write-Host "Docker Compose status for ${ServiceName}:"
  & docker compose -f $composeFile ps $ServiceName

  Write-Host "Recent logs for ${ServiceName}:"
  & docker compose -f $composeFile logs --tail 120 $ServiceName
}

function Wait-RuntimeStackReady {
  $healthChecks = @(
    @{ Url = "http://localhost:3002/health"; ServiceName = "auth-service" },
    @{ Url = "http://localhost:3003/health"; ServiceName = "billing-service" },
    @{ Url = "http://localhost:3004/health"; ServiceName = "saga-orchestrator" },
    @{ Url = "http://localhost:8082/health"; ServiceName = "tenant-service" },
    @{ Url = "http://localhost:8083/health"; ServiceName = "usage-service" },
    @{ Url = "http://localhost:8084/health"; ServiceName = "project-service" },
    @{ Url = "http://localhost:8085/health"; ServiceName = "audit-service" },
    @{ Url = "http://localhost:8080/health"; ServiceName = "gateway" }
  )

  foreach ($healthCheck in $healthChecks) {
    Wait-HttpReady -Url $healthCheck.Url -ServiceName $healthCheck.ServiceName
  }
}

function Ensure-DockerDaemon {
  $previousErrorActionPreference = $ErrorActionPreference
  $ErrorActionPreference = "SilentlyContinue"
  try {
    $dockerInfoOutput = & docker info 2>&1 | Out-String
    $dockerInfoExitCode = $LASTEXITCODE
  }
  finally {
    $ErrorActionPreference = $previousErrorActionPreference
  }

  if ($dockerInfoExitCode -eq 0) {
    return
  }

  $summary = "Could not connect to Docker daemon."
  if ($dockerInfoOutput -match "error during connect:[^\r\n]*") {
    $summary = $Matches[0]
  }

  throw "Docker daemon is not available. Start Docker Desktop before running integration tests. $summary"
}

Push-Location $repoRoot
try {
  Ensure-DockerDaemon

  if (-not $SkipStackStart) {
    Write-Host "Starting integration infrastructure services..."
    & docker compose -f $composeFile up -d $infraServices
    if ($LASTEXITCODE -ne 0) {
      throw "Could not start Docker Compose infrastructure services for integration tests."
    }
  }

  if (-not $SkipMigrations) {
    Write-Host "Applying database migrations..."
    & (Join-Path $repoRoot "scripts/db/migrate.ps1")
    if ($LASTEXITCODE -ne 0) {
      throw "Database migration step failed before integration tests."
    }

    Write-Host "Re-running database migrations to verify idempotency..."
    & (Join-Path $repoRoot "scripts/db/migrate.ps1")
    if ($LASTEXITCODE -ne 0) {
      throw "Database migration idempotency verification failed."
    }
  }

  if (-not $SkipStackStart) {
    Write-Host "Starting integration runtime services..."
    & docker compose -f $composeFile up -d --build $runtimeServices
    if ($LASTEXITCODE -ne 0) {
      throw "Could not start Docker Compose runtime services for integration tests."
    }
  }

  Wait-RuntimeStackReady

  Write-Host "Running runtime contract test suite..."
  & node --test --test-concurrency=1 "tests/contract/runtime/**/*.test.mjs"
  if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
  }

  Write-Host "Running integration test suite..."
  & node --test --test-concurrency=1 "tests/integration/**/*.test.mjs"
  if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
  }
}
finally {
  Pop-Location
}
