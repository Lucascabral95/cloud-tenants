param(
  [switch] $Check
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$gatewayDir = Join-Path $repoRoot "apps/gateway"
$cacheRoot = Join-Path $gatewayDir ".cache"
$env:GOCACHE = Join-Path $cacheRoot "go-build-codex"
$env:GOTMPDIR = Join-Path $cacheRoot "go-tmp-codex"

foreach ($path in @($cacheRoot, $env:GOCACHE, $env:GOTMPDIR)) {
  if (-not (Test-Path $path)) {
    New-Item -ItemType Directory -Path $path -Force | Out-Null
  }
}

Push-Location $gatewayDir
try {
  go run github.com/swaggo/swag/cmd/swag@v1.16.6 init `
    -g main.go `
    -d ./cmd/gateway,./internal/http `
    -o internal/http/swagger `
    --parseInternal

  if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
  }
}
finally {
  Pop-Location
}

if ($Check) {
  git diff --exit-code -- apps/gateway/internal/http/swagger
  if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
  }
}
