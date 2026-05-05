Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

if ($env:OS -eq "Windows_NT" -and $env:CI -ne "true") {
  throw "Go race tests require a CGO toolchain. Run this script in WSL/Linux or in CI."
}

function Resolve-CacheRoot {
  param(
    [string]$RepoRoot
  )

  $candidates = @()
  if ($env:OS -eq "Windows_NT" -and (Test-Path "C:\tmp")) {
    $candidates += (Join-Path "C:\tmp" "cloud-tenants-cache")
  }
  $candidates += (Join-Path $RepoRoot ".cache")

  foreach ($candidate in $candidates) {
    try {
      if (-not (Test-Path $candidate)) {
        New-Item -ItemType Directory -Path $candidate -Force | Out-Null
      }
      return $candidate
    } catch {
      continue
    }
  }

  throw "Unable to create a writable cache directory for Go race testing."
}

$repoRoot = (Resolve-Path ".").Path
$cacheRoot = Resolve-CacheRoot -RepoRoot $repoRoot
$env:GOCACHE = Join-Path $cacheRoot "go-build"
$env:GOTMPDIR = Join-Path $cacheRoot "go-tmp"

foreach ($path in @($cacheRoot, $env:GOCACHE, $env:GOTMPDIR)) {
  if (-not (Test-Path $path)) {
    New-Item -ItemType Directory -Path $path | Out-Null
  }
}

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
    go test -race ./...
    if ($LASTEXITCODE -ne 0) {
      exit $LASTEXITCODE
    }
  } finally {
    Pop-Location
  }
}
