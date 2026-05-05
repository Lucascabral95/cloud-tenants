Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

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
    }
    catch {
      continue
    }
  }

  throw "Unable to create a writable cache directory for Go tooling."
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

$targets = @(
  @{ Directory = "apps/gateway"; Package = "./cmd/gateway" },
  @{ Directory = "apps/tenant-service"; Package = "./cmd/server" },
  @{ Directory = "apps/usage-service"; Package = "./cmd/server" },
  @{ Directory = "apps/project-service"; Package = "./cmd/server" },
  @{ Directory = "apps/audit-service"; Package = "./cmd/server" }
)

foreach ($target in $targets) {
  Push-Location $target.Directory
  try {
    go build $target.Package
    if ($LASTEXITCODE -ne 0) {
      exit $LASTEXITCODE
    }
  }
  finally {
    Pop-Location
  }
}
