Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path ".").Path
$env:BUF_CACHE_DIR = Join-Path $repoRoot ".buf-cache"
$nodeBin = Join-Path $repoRoot "node_modules/.bin"
$env:PATH = "$nodeBin;$env:PATH"

if ($null -eq (Get-Command "protoc-gen-es" -ErrorAction SilentlyContinue)) {
  Write-Error "protoc-gen-es is missing. Install it with: npm install --save-dev @bufbuild/protoc-gen-es"
  exit 1
}

npm exec -- buf generate proto --template proto/buf.gen.ts.yaml
if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}
