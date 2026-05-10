param(
  [string]$TerraformDir = "infra/terraform/envs/dev"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

. (Join-Path $PSScriptRoot "aws-deploy-common.ps1")

$tfDir = Resolve-TerraformDir -ScriptRoot $PSScriptRoot -TerraformDir $TerraformDir

Require-Command "terraform"

$outputs = Get-TerraformOutputs -TerraformDir $tfDir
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
