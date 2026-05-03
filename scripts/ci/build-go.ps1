Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path ".").Path
$env:GOCACHE = Join-Path $repoRoot ".gocache"

$packages = @(
  "./apps/gateway/cmd/gateway",
  "./apps/tenant-service/cmd/server",
  "./apps/usage-service/cmd/server",
  "./apps/project-service/cmd/server",
  "./apps/audit-service/cmd/server"
)

foreach ($package in $packages) {
  go build $package
  if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
  }
}
