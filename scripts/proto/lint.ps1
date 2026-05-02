Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path ".").Path
$env:BUF_CACHE_DIR = Join-Path $repoRoot ".buf-cache"

npm exec -- buf lint proto
if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}
