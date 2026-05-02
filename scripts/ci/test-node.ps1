Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

npm run test --workspaces --if-present
if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}
