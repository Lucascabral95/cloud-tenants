param(
  [Parameter(Mandatory = $true)]
  [ValidateSet("gateway", "tenant", "usage", "project", "audit")]
  [string] $Service
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path ".").Path
$env:GOCACHE = Join-Path $repoRoot ".gocache"

$packages = @{
  gateway = "./apps/gateway/cmd/gateway"
  tenant = "./apps/tenant-service/cmd/server"
  usage = "./apps/usage-service/cmd/server"
  project = "./apps/project-service/cmd/server"
  audit = "./apps/audit-service/cmd/server"
}

go run $packages[$Service]
if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}
