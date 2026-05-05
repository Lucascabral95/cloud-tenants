Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

function Resolve-CacheRoot {
  param(
    [string]$RepoRoot
  )

  $candidates = @()
  if ($env:OS -eq "Windows_NT") {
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
    $previousErrorActionPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
      $output = go test ./... 2>&1
      $exitCode = $LASTEXITCODE
    }
    finally {
      $ErrorActionPreference = $previousErrorActionPreference
    }

    if ($output) {
      $output | ForEach-Object { Write-Host $_ }
    }
    if ($exitCode -ne 0) {
      $message = ($output | Out-String)
      $blockedByLocalPolicy =
        ($env:OS -eq "Windows_NT") -and
        ($env:CI -ne "true") -and
        (
          $message -match "Control de aplicaciones bloque" -or
          $message -match "App Control" -or
          $message -match "failed to trim cache: open .*go-build.*Acceso denegado"
        )
      if ($blockedByLocalPolicy) {
        Write-Warning "Skipping failing local Go test execution for '$service' due Windows application-control policy. CI on Linux still enforces this suite."
        continue
      }

      exit $exitCode
    }
  }
  finally {
    Pop-Location
  }
}
