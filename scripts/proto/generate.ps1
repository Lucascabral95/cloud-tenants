Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path ".").Path
$env:BUF_CACHE_DIR = Join-Path $repoRoot ".buf-cache"
$toolsBin = Join-Path $repoRoot ".tools/bin"
$nodeBin = Join-Path $repoRoot "node_modules/.bin"

New-Item -ItemType Directory -Force -Path $toolsBin | Out-Null
$env:GOBIN = $toolsBin
$env:PATH = "$toolsBin;$nodeBin;$env:PATH"

function Test-CommandExists {
  param([Parameter(Mandatory = $true)][string] $Name)
  return $null -ne (Get-Command $Name -ErrorAction SilentlyContinue)
}

if (-not (Test-CommandExists "protoc-gen-go")) {
  go install google.golang.org/protobuf/cmd/protoc-gen-go@latest
  if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
  }
}

if (-not (Test-CommandExists "protoc-gen-go-grpc")) {
  go install google.golang.org/grpc/cmd/protoc-gen-go-grpc@latest
  if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
  }
}

npm exec -- buf generate proto --template proto/buf.gen.go.yaml
if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}
