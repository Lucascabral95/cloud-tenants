Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path ".").Path
$env:GOCACHE = Join-Path $repoRoot ".gocache"

$services = @(
  "apps/gateway",
  "apps/tenant-service",
  "apps/usage-service",
  "apps/project-service",
  "apps/audit-service"
)

foreach ($service in $services) {
  Push-Location $service
  try {
    go test ./...
    if ($LASTEXITCODE -ne 0) {
      exit $LASTEXITCODE
    }
  }
  finally {
    Pop-Location
  }
}
