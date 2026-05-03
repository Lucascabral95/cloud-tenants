param(
  [switch] $IncludeDependencies
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path ".").Path

$paths = @(
  ".gocache",
  ".npm-cache",
  ".buf-cache",
  ".tools",
  "gen",
  "apps/web/.next",
  "apps/auth-service/dist",
  "apps/billing-service/dist",
  "apps/saga-orchestrator/dist"
)

if ($IncludeDependencies) {
  $paths += @(
    "node_modules",
    "apps/auth-service/node_modules",
    "apps/billing-service/node_modules",
    "apps/saga-orchestrator/node_modules",
    "apps/web/node_modules"
  )
}

foreach ($path in $paths) {
  if (-not (Test-Path -LiteralPath $path)) {
    continue
  }

  $target = (Resolve-Path -LiteralPath $path).Path
  if (-not $target.StartsWith($repoRoot)) {
    throw "Refusing to remove path outside workspace: $target"
  }

  Remove-Item -LiteralPath $target -Recurse -Force
}
