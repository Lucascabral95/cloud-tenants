$ErrorActionPreference = "Stop"

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")

Push-Location $repoRoot
try {
  & (Join-Path $repoRoot "scripts/ci/buf-lint.ps1")
  node scripts/ci/validate-event-contracts.mjs
  node scripts/ci/validate-openapi.mjs
}
finally {
  Pop-Location
}
