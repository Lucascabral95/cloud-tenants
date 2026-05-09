param(
  [string]$TerraformDir = "infra/terraform/envs/dev"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$tfDir = Join-Path $repoRoot $TerraformDir

if (-not (Get-Command terraform -ErrorAction SilentlyContinue)) {
  throw "terraform is required but was not found on PATH."
}

$outputsJson = & terraform -chdir=$tfDir output -json
if ($LASTEXITCODE -ne 0) {
  throw "Could not read Terraform outputs from $tfDir."
}

$outputs = $outputsJson | ConvertFrom-Json
$webUrl = $outputs.web_url.value
$gatewayUrl = $outputs.gateway_url.value

function Assert-HttpStatus {
  param(
    [Parameter(Mandatory = $true)][string]$Url,
    [Parameter(Mandatory = $true)][int[]]$ExpectedStatus
  )

  try {
    $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 15
  } catch {
    if ($_.Exception.Response -and $_.Exception.Response.StatusCode) {
      $response = [PSCustomObject]@{
        StatusCode = [int]$_.Exception.Response.StatusCode
      }
    } else {
      throw "Request failed for $Url. $($_.Exception.Message)"
    }
  }

  if ($ExpectedStatus -notcontains $response.StatusCode) {
    throw "Expected $Url to return one of [$($ExpectedStatus -join ', ')], got $($response.StatusCode)."
  }

  Write-Host "OK $($response.StatusCode): $Url"
}

Assert-HttpStatus -Url "$webUrl/health" -ExpectedStatus @(200)
Assert-HttpStatus -Url "$gatewayUrl/me" -ExpectedStatus @(401)

Write-Host "AWS smoke checks completed successfully."
