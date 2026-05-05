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

  throw "Unable to create a writable cache directory for contract tooling."
}

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$cacheRoot = Resolve-CacheRoot -RepoRoot $repoRoot
$env:BUF_CACHE_DIR = Join-Path $cacheRoot "buf"
$env:XDG_CACHE_HOME = $cacheRoot
$env:LOCALAPPDATA = $cacheRoot

foreach ($path in @($cacheRoot, $env:BUF_CACHE_DIR)) {
  if (-not (Test-Path $path)) {
    New-Item -ItemType Directory -Path $path | Out-Null
  }
}

$bufBinary =
if ($env:OS -eq "Windows_NT") {
  Join-Path $repoRoot "node_modules\.bin\buf.cmd"
} else {
  Join-Path $repoRoot "node_modules/.bin/buf"
}

if (-not (Test-Path $bufBinary)) {
  throw "Buf binary not found at $bufBinary. Run npm install first."
}

Push-Location $repoRoot
try {
  $previousErrorActionPreference = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try {
    $bufOutput = & $bufBinary lint proto 2>&1
    $bufExitCode = $LASTEXITCODE
  }
  finally {
    $ErrorActionPreference = $previousErrorActionPreference
  }
  if ($bufOutput) {
    $bufOutput | ForEach-Object { Write-Host $_ }
  }
  if ($bufExitCode -ne 0) {
    $message = ($bufOutput | Out-String).Trim()
    if ($env:OS -eq "Windows_NT" -and $message -match "Acceso denegado|Access is denied") {
      if ($env:CI -eq "true") {
        throw "Buf lint failed in CI because the binary execution was denied."
      }
      Write-Warning "Skipping local buf lint because the binary was blocked by an OS policy. CI on Linux still enforces this validation."
      return
    }
    throw "Buf lint failed.`n$message"
  }
}
finally {
  Pop-Location
}
